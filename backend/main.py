"""Anti-Bullying SOS prototype backend (FastAPI + SQLite).

NON-EMERGENCY DEMO SOFTWARE. This server is a school-project prototype.
It is not connected to 911, PNP, or any emergency dispatch system.

Run from the backend/ folder:
    uvicorn main:app --host 0.0.0.0 --port 8000 --reload

Environment variables are read from backend/.env (see .env.example).
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import logging
import math
import os
import secrets
import threading
import time
import uuid
from collections import deque
from contextlib import asynccontextmanager
from datetime import timedelta
from pathlib import Path
from typing import Annotated, AsyncIterator, Literal

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from passlib.context import CryptContext
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select, text
from sqlalchemy.orm import Session, selectinload

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

# database.py reads DATABASE_URL at import time, so import it after load_dotenv.
import database as db  # noqa: E402
import auth  # noqa: E402
from chatbot import DISCLAIMER as CHAT_DISCLAIMER, answer_question  # noqa: E402
from identity import get_provider, mask_reference  # noqa: E402
from notifications import (  # noqa: E402
    build_alert_text,
    maps_link,
    notify_all,
    reverse_geocode,
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger("sos.main")

# --------------------------------------------------------------------------- #
# Configuration helpers
# --------------------------------------------------------------------------- #


def env_int(name: str, default: int) -> int:
    try:
        return int(os.getenv(name, "") or default)
    except ValueError:
        return default


def env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, "") or default)
    except ValueError:
        return default


def env_bool(name: str, default: bool) -> bool:
    raw = (os.getenv(name) or "").strip().lower()
    if raw in ("1", "true", "yes", "on"):
        return True
    if raw in ("0", "false", "no", "off"):
        return False
    return default


START_RATE_LIMIT = env_int("START_RATE_LIMIT_PER_MINUTE", 5)
RETENTION_HOURS = env_float("BREADCRUMB_RETENTION_HOURS", 24.0)
RESOLVE_MAX_ATTEMPTS = env_int("RESOLVE_MAX_ATTEMPTS", 5)
RESOLVE_LOCKOUT_SECONDS = env_int("RESOLVE_LOCKOUT_SECONDS", 60)
REDACT_LABELS = env_bool("REDACT_LABEL_IN_ALERTS", False)
TRUST_PROXY_HEADERS = env_bool("TRUST_PROXY_HEADERS", False)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


# --------------------------------------------------------------------------- #
# Per-IP sliding-window rate limiter for POST /sos/start
# --------------------------------------------------------------------------- #


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: float = 60.0, max_keys: int = 10_000) -> None:
        self.limit = max(1, limit)
        self.window = window_seconds
        self.max_keys = max_keys
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def check(self, key: str) -> tuple[bool, int]:
        """Record a hit. Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            if len(self._hits) > self.max_keys:
                self._prune_empty(now)
            hits = self._hits.setdefault(key, deque())
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                retry_after = max(1, math.ceil(self.window - (now - hits[0])))
                return False, retry_after
            hits.append(now)
            return True, 0

    def _prune_empty(self, now: float) -> None:
        stale = [
            k for k, v in self._hits.items() if not v or now - v[-1] >= self.window
        ]
        for k in stale:
            del self._hits[k]


start_limiter = SlidingWindowLimiter(limit=START_RATE_LIMIT, window_seconds=60.0)
login_limiter = SlidingWindowLimiter(limit=env_int("LOGIN_RATE_LIMIT_PER_MINUTE", 10), window_seconds=60.0)
chat_limiter = SlidingWindowLimiter(limit=env_int("CHAT_RATE_LIMIT_PER_MINUTE", 12), window_seconds=60.0)


# --------------------------------------------------------------------------- #
# Database dependency
# --------------------------------------------------------------------------- #


def get_session() -> AsyncIterator[Session]:
    session = db.SessionLocal()
    try:
        yield session
    finally:
        session.close()


SessionDep = Annotated[Session, Depends(get_session)]


def require_responder(request: Request) -> dict[str, object]:
    """Allow only requests with a valid responder Bearer token."""
    header = request.headers.get("authorization") or ""
    parts = header.split()
    if len(parts) != 2 or parts[0].lower() != "bearer":
        raise HTTPException(
            status_code=401,
            detail="Responder login required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    claims = auth.verify_access_token(parts[1])
    if claims is None:
        raise HTTPException(
            status_code=401,
            detail="Session is invalid or expired. Sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    if claims.get("role") != "responder":
        raise HTTPException(status_code=403, detail="Responder access required")
    return claims


ResponderDep = Annotated[dict[str, object], Depends(require_responder)]


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #


class SOSStartRequest(BaseModel):
    user_label: str = Field(min_length=1, max_length=60)
    mode: Literal["silent", "alarm"]
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    pin: str = Field(min_length=4, max_length=8, pattern=r"^\d{4,8}$")
    is_drill: bool = False

    @field_validator("user_label")
    @classmethod
    def _clean_label(cls, value: str) -> str:
        cleaned = " ".join(value.split())
        if not cleaned:
            raise ValueError("user_label must not be blank")
        return cleaned


class SOSStartResponse(BaseModel):
    incident_id: str
    status: str
    address: str
    maps_link: str
    resolve_token: str


class LocationUpdate(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0, le=100_000)


class LocationUpdateResponse(BaseModel):
    ok: bool
    points_recorded: int


class ResolveRequest(BaseModel):
    pin: str = Field(min_length=1, max_length=32)
    resolve_token: str = Field(min_length=16, max_length=128)


class ResolveResponse(BaseModel):
    incident_id: str
    status: str
    resolved_at: str


class BreadcrumbOut(BaseModel):
    lat: float
    lng: float
    accuracy: float | None
    ts: str


class IdentityOut(BaseModel):
    status: Literal["none", "pending", "verified", "rejected"]
    provider: str | None
    id_type: str | None
    reference_masked: str | None
    submitted_at: str | None
    reviewed_at: str | None


class IdentitySubmitRequest(BaseModel):
    id_type: Literal["student_id", "school_id", "other"]
    id_reference: str = Field(min_length=3, max_length=40)
    consent: bool
    provider: str | None = Field(default=None, max_length=32)
    resolve_token: str = Field(min_length=16, max_length=128)

    @field_validator("id_reference")
    @classmethod
    def _clean_reference(cls, value: str) -> str:
        cleaned = "".join(value.split())
        if not cleaned or not cleaned.replace("-", "").isalnum():
            raise ValueError("Use letters, numbers and dashes only")
        return cleaned.upper()

    @field_validator("consent")
    @classmethod
    def _require_consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Consent is required to attach an ID")
        return value


class IdentityReviewRequest(BaseModel):
    decision: Literal["verified", "rejected"]


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=200)


class LoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"]
    expires_in: int
    role: Literal["responder"]


class StudentLoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=40)
    pin: str = Field(min_length=1, max_length=32)


class StudentProfile(BaseModel):
    username: str
    display_name: str
    label: str
    student_id: str | None
    trusted_contact: str | None
    campus_security: str | None
    barangay_desk: str | None


class StudentLoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"]
    expires_in: int
    role: Literal["student"]
    profile: StudentProfile


class ChatRequest(BaseModel):
    message: str = Field(min_length=2, max_length=500)
    lat: float | None = Field(default=None, ge=-90, le=90)
    lng: float | None = Field(default=None, ge=-180, le=180)

    @field_validator("message")
    @classmethod
    def _clean_message(cls, value: str) -> str:
        cleaned = " ".join("".join(ch for ch in value if ch.isprintable()).split())
        if len(cleaned) < 2:
            raise ValueError("message must have at least 2 characters")
        return cleaned


class NearbyPlaceOut(BaseModel):
    name: str
    address: str | None
    distance_m: int
    lat: float
    lng: float
    osm_link: str
    source: str


class ChatResponse(BaseModel):
    reply: str
    mode: Literal["gemini", "guide"]
    emergency: bool
    nearby: list[NearbyPlaceOut]
    disclaimer: str


class IncidentOut(BaseModel):
    incident_id: str
    user_label: str
    mode: Literal["silent", "alarm"]
    is_drill: bool
    status: Literal["ACTIVE", "RESOLVED"]
    address: str
    maps_link: str
    lat: float
    lng: float
    created_at: str
    resolved_at: str | None
    acknowledged_at: str | None
    acknowledged_by: str | None
    breadcrumbs: list[BreadcrumbOut]
    identity: IdentityOut


class IncidentStatusOut(BaseModel):
    """Small status reply for the student's Active SOS screen."""

    incident_id: str
    status: Literal["ACTIVE", "RESOLVED"]
    acknowledged_at: str | None
    acknowledged_by: str | None
    points_recorded: int
    last_location_at: str | None


class HealthResponse(BaseModel):
    status: str
    time: str
    database: str
    identity_provider: str
    face_match: bool


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #


def incident_to_out(incident: db.Incident, include_breadcrumbs: bool = True) -> IncidentOut:
    points: list[BreadcrumbOut] = []
    if include_breadcrumbs:
        points = [
            BreadcrumbOut(lat=b.lat, lng=b.lng, accuracy=b.accuracy, ts=db.iso_utc(b.created_at) or "")
            for b in incident.breadcrumbs
        ]
    return IncidentOut(
        incident_id=incident.id,
        user_label=incident.user_label,
        mode="alarm" if incident.mode == "alarm" else "silent",
        is_drill=bool(incident.is_drill),
        status="RESOLVED" if incident.status == "RESOLVED" else "ACTIVE",
        address=incident.address,
        maps_link=incident.maps_link,
        lat=incident.lat,
        lng=incident.lng,
        created_at=db.iso_utc(incident.created_at) or "",
        resolved_at=db.iso_utc(incident.resolved_at),
        acknowledged_at=db.iso_utc(incident.acknowledged_at),
        acknowledged_by=incident.acknowledged_by,
        breadcrumbs=points,
        identity=identity_out(incident),
    )


def identity_out(incident: db.Incident) -> IdentityOut:
    status = incident.identity_status if incident.identity_status in ("none", "pending", "verified", "rejected") else "none"
    return IdentityOut(
        status=status,
        provider=incident.identity_provider,
        id_type=incident.identity_id_type,
        reference_masked=incident.identity_reference_masked,
        submitted_at=db.iso_utc(incident.identity_submitted_at),
        reviewed_at=db.iso_utc(incident.identity_reviewed_at),
    )


def new_incident_id(session: Session) -> str:
    for _ in range(10):
        candidate = uuid.uuid4().hex[:8]
        if session.get(db.Incident, candidate) is None:
            return candidate
    raise HTTPException(status_code=503, detail="Could not allocate an incident id. Try again.")


def client_ip(request: Request) -> str:
    # X-Forwarded-For is trusted only when the server runs behind a known proxy.
    if TRUST_PROXY_HEADERS:
        forwarded = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        if forwarded:
            return forwarded
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def resolve_token_matches(incident: db.Incident, token: str) -> bool:
    """Compare a plain resolve token with the stored SHA-256 hash."""
    if not incident.resolve_token_hash or not token:
        return False
    digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
    return hmac.compare_digest(digest, incident.resolve_token_hash)


def rate_limit_key(request: Request) -> str:
    """Limit each app install separately, so one school NAT does not block all students."""
    ip = client_ip(request)
    device = "".join(ch for ch in (request.headers.get("x-device-id") or "") if ch.isalnum() or ch in "-_")
    if 8 <= len(device) <= 64:
        return f"dev:{device}|ip:{ip}"
    return f"ip:{ip}"


# --------------------------------------------------------------------------- #
# App lifespan: create tables, purge old breadcrumbs on a timer
# --------------------------------------------------------------------------- #


async def _purge_task() -> None:
    while True:
        await asyncio.sleep(900)  # every 15 minutes
        try:
            with db.SessionLocal() as session:
                removed = db.purge_expired_data(session, RETENTION_HOURS)
            if removed["breadcrumbs_deleted"] or removed["incidents_deleted"]:
                logger.info(
                    "Privacy purge removed %s breadcrumb(s) and %s resolved incident(s)",
                    removed["breadcrumbs_deleted"],
                    removed["incidents_deleted"],
                )
        except Exception:  # noqa: BLE001 - never let the janitor task die
            logger.exception("Privacy purge failed")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    db.init_db()
    with db.SessionLocal() as session:
        removed = db.purge_expired_data(session, RETENTION_HOURS)
    logger.info(
        "Database ready. Privacy retention: %s h. Purged %s old breadcrumb(s). "
        "Telegram: %s, ntfy: %s",
        RETENTION_HOURS,
        removed["breadcrumbs_deleted"],
        "configured" if os.getenv("TELEGRAM_BOT_TOKEN") and os.getenv("TELEGRAM_CHAT_ID") else "off",
        "configured" if os.getenv("NTFY_TOPIC") else "off",
    )
    if not auth.login_configured():
        logger.warning("Responder login is off: set RESPONDER_PASSWORD or RESPONDER_PASSWORD_HASH in backend/.env")
    elif auth.JWT_SECRET_IS_EPHEMERAL:
        logger.warning("JWT_SECRET is not set: responder sessions end when the server restarts")
    task = asyncio.create_task(_purge_task())
    try:
        yield
    finally:
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title="Anti-Bullying SOS Prototype (Non-Emergency Demo Software)",
    description=(
        "School prototype API. Non-Emergency Demo Software. "
        "Not connected to 911, PNP, or any emergency dispatch service."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

cors_origins = [o.strip() for o in (os.getenv("CORS_ORIGINS") or "*").split(",") if o.strip()]
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins or ["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=BASE_DIR / "static"), name="static")


# --------------------------------------------------------------------------- #
# Routes
# --------------------------------------------------------------------------- #


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    return RedirectResponse(url="/dashboard")


@app.get("/health", response_model=HealthResponse)
def health() -> HealthResponse:
    database_status = "ok"
    try:
        with db.SessionLocal() as session:
            session.execute(text("SELECT 1"))
    except Exception:  # noqa: BLE001
        logger.exception("Health check: database error")
        database_status = "error"
    return HealthResponse(
        status="ok" if database_status == "ok" else "degraded",
        time=db.iso_utc(db.utcnow()) or "",
        database=database_status,
        identity_provider=get_provider(None).name,
        face_match=False,
    )


@app.get("/dashboard", include_in_schema=False)
def dashboard() -> FileResponse:
    return FileResponse(
        BASE_DIR / "static" / "dashboard.html",
        media_type="text/html",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/chat", response_model=ChatResponse)
async def chat(payload: ChatRequest, request: Request) -> ChatResponse:
    """Student safety chat. Public, rate-limited, and never stored in the database."""
    allowed, retry_after = chat_limiter.check(rate_limit_key(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many chat messages. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
    lat = payload.lat if payload.lat is not None and payload.lng is not None else None
    lng = payload.lng if payload.lat is not None and payload.lng is not None else None
    result = await answer_question(payload.message, lat, lng)
    logger.info(
        "Chat answered: mode=%s emergency=%s nearby=%d",
        result["mode"],
        result["emergency"],
        len(result["nearby"]),
    )
    return ChatResponse(
        reply=result["reply"],
        mode=result["mode"],
        emergency=bool(result["emergency"]),
        nearby=[NearbyPlaceOut(**place) for place in result["nearby"]],
        disclaimer=CHAT_DISCLAIMER,
    )


@app.post("/auth/login", response_model=LoginResponse)
def responder_login(payload: LoginRequest, request: Request, session: SessionDep) -> LoginResponse:
    allowed, retry_after = login_limiter.check(client_ip(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many login attempts. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
    username = payload.username.strip().lower()
    account = session.execute(
        select(db.Account).where(
            db.Account.username == username,
            db.Account.role == "responder",
            db.Account.active.is_(True),
        )
    ).scalar_one_or_none()
    has_responders = account is not None or session.execute(
        select(db.Account.id).where(db.Account.role == "responder", db.Account.active.is_(True))
    ).first() is not None

    if account is not None:
        if not auth.verify_secret(payload.password, account.secret_hash):
            logger.warning("Responder login failed from %s", client_ip(request))
            raise HTTPException(status_code=401, detail="Invalid username or password.")
        token, expires_in = auth.create_access_token(account.username, "responder")
        return LoginResponse(access_token=token, token_type="bearer", expires_in=expires_in, role="responder")

    if auth.login_configured():
        if not auth.verify_credentials(payload.username, payload.password):
            logger.warning("Responder login failed from %s", client_ip(request))
            raise HTTPException(status_code=401, detail="Invalid username or password.")
        token, expires_in = auth.create_access_token(payload.username.strip(), "responder")
        return LoginResponse(access_token=token, token_type="bearer", expires_in=expires_in, role="responder")

    if not has_responders:
        raise HTTPException(
            status_code=503,
            detail=(
                "Responder login is not configured. Run backend/scripts/seed_test_accounts.py "
                "or set RESPONDER_PASSWORD in backend/.env."
            ),
        )
    logger.warning("Responder login failed from %s", client_ip(request))
    raise HTTPException(status_code=401, detail="Invalid username or password.")


@app.post("/auth/student-login", response_model=StudentLoginResponse)
def student_login(payload: StudentLoginRequest, request: Request, session: SessionDep) -> StudentLoginResponse:
    """Sign in with a seeded test student account. Returns the profile for the app."""
    allowed, retry_after = login_limiter.check(client_ip(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many login attempts. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )
    username = payload.username.strip().lower()
    account = session.execute(
        select(db.Account).where(
            db.Account.username == username,
            db.Account.role == "student",
            db.Account.active.is_(True),
        )
    ).scalar_one_or_none()
    has_students = session.execute(
        select(db.Account.id).where(db.Account.role == "student", db.Account.active.is_(True))
    ).first() is not None
    if account is None:
        if not has_students:
            raise HTTPException(
                status_code=503,
                detail="Student login is not configured. Run backend/scripts/seed_test_accounts.py.",
            )
        raise HTTPException(status_code=401, detail="Invalid username or PIN.")
    if not auth.verify_secret(payload.pin, account.secret_hash):
        logger.warning("Student login failed from %s", client_ip(request))
        raise HTTPException(status_code=401, detail="Invalid username or PIN.")
    token, expires_in = auth.create_access_token(account.username, "student")
    profile = StudentProfile(
        username=account.username,
        display_name=account.display_name,
        label=account.label or account.display_name,
        student_id=account.student_id,
        trusted_contact=account.trusted_contact,
        campus_security=account.campus_security,
        barangay_desk=account.barangay_desk,
    )
    return StudentLoginResponse(
        access_token=token, token_type="bearer", expires_in=expires_in, role="student", profile=profile
    )


@app.post("/sos/start", response_model=SOSStartResponse, status_code=201)
async def start_sos(payload: SOSStartRequest, request: Request, session: SessionDep) -> SOSStartResponse:
    allowed, retry_after = start_limiter.check(rate_limit_key(request))
    if not allowed:
        raise HTTPException(
            status_code=429,
            detail=f"Too many SOS requests. Try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    # Reverse geocode first (1 req/sec, 4s timeout, falls back to coordinates).
    address = await reverse_geocode(payload.lat, payload.lng)
    link = maps_link(payload.lat, payload.lng)

    incident_id = new_incident_id(session)
    resolve_token = secrets.token_urlsafe(24)
    incident = db.Incident(
        id=incident_id,
        user_label=payload.user_label,
        mode=payload.mode,
        is_drill=payload.is_drill,
        status="ACTIVE",
        pin_hash=pwd_context.hash(payload.pin),
        address=address,
        lat=payload.lat,
        lng=payload.lng,
        maps_link=link,
        created_at=db.utcnow(),
        failed_attempts=0,
        # Only a hash of the resolve token is stored; the plain token is returned once.
        resolve_token_hash=hashlib.sha256(resolve_token.encode("utf-8")).hexdigest(),
    )
    incident.breadcrumbs.append(
        db.Breadcrumb(lat=payload.lat, lng=payload.lng, accuracy=None, created_at=incident.created_at)
    )
    session.add(incident)
    session.commit()

    if payload.is_drill:
        # Test drills never send Telegram or ntfy alerts.
        logger.info("Test drill started: id=%s mode=%s (no alerts sent)", incident_id, payload.mode)
    else:
        alert_text = build_alert_text(
            payload.mode, incident_id, payload.user_label, address, link, redact_label=REDACT_LABELS
        )
        title = "SOS - ALARM" if payload.mode == "alarm" else "SOS - SILENT"
        # Failures inside notifications are logged and swallowed; the incident stays recorded.
        await notify_all(
            alert_text,
            title=title,
            priority="urgent" if payload.mode == "alarm" else "high",
            tags="rotating_light",
        )
        logger.info("SOS started: id=%s mode=%s", incident_id, payload.mode)

    return SOSStartResponse(
        incident_id=incident_id,
        status="ACTIVE",
        address=address,
        maps_link=link,
        resolve_token=resolve_token,
    )


@app.post("/sos/{incident_id}/location", response_model=LocationUpdateResponse)
def update_location(incident_id: str, payload: LocationUpdate, session: SessionDep) -> LocationUpdateResponse:
    incident = session.get(db.Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if incident.status != "ACTIVE":
        raise HTTPException(status_code=409, detail="Incident is not active")

    session.add(
        db.Breadcrumb(
            incident_id=incident.id,
            lat=payload.lat,
            lng=payload.lng,
            accuracy=payload.accuracy,
            created_at=db.utcnow(),
        )
    )
    session.commit()
    count = session.query(db.Breadcrumb).filter(db.Breadcrumb.incident_id == incident.id).count()
    return LocationUpdateResponse(ok=True, points_recorded=count)


@app.post("/sos/{incident_id}/resolve", response_model=ResolveResponse)
async def resolve_sos(incident_id: str, payload: ResolveRequest, session: SessionDep) -> ResolveResponse:
    incident = session.get(db.Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if incident.status != "ACTIVE":
        raise HTTPException(status_code=409, detail="Incident is already resolved")
    if not resolve_token_matches(incident, payload.resolve_token):
        # Generic message: do not reveal whether the token or the PIN was wrong.
        raise HTTPException(status_code=403, detail="Invalid request")

    now = db.utcnow()

    # Lockout check. The response is deliberately generic: no hints about the PIN.
    if incident.locked_until is not None:
        if incident.locked_until > now:
            wait = max(1, math.ceil((incident.locked_until - now).total_seconds()))
            raise HTTPException(
                status_code=423,
                detail=f"Too many attempts. Try again in {wait} seconds.",
                headers={"Retry-After": str(wait)},
            )
        # Lockout expired: start with a fresh attempt budget.
        incident.locked_until = None
        incident.failed_attempts = 0

    if not pwd_context.verify(payload.pin, incident.pin_hash):
        incident.failed_attempts += 1
        if incident.failed_attempts >= RESOLVE_MAX_ATTEMPTS:
            incident.failed_attempts = 0
            incident.locked_until = now + timedelta(seconds=RESOLVE_LOCKOUT_SECONDS)
            session.commit()
            logger.warning("Resolve locked for incident %s for %ss", incident.id, RESOLVE_LOCKOUT_SECONDS)
            raise HTTPException(
                status_code=423,
                detail=f"Too many attempts. Try again in {RESOLVE_LOCKOUT_SECONDS} seconds.",
                headers={"Retry-After": str(RESOLVE_LOCKOUT_SECONDS)},
            )
        session.commit()
        raise HTTPException(status_code=403, detail="Invalid PIN")

    incident.status = "RESOLVED"
    incident.resolved_at = now
    incident.failed_attempts = 0
    incident.locked_until = None
    incident.resolve_token_hash = None
    session.commit()
    logger.info("SOS resolved: id=%s%s", incident.id, " (test drill, no alert)" if incident.is_drill else "")

    resolved_at = db.iso_utc(now) or ""
    if not incident.is_drill:
        shown_user = "[hidden - see dashboard]" if REDACT_LABELS else incident.user_label
        text_out = (
            f"[SOS RESOLVED] ID: {incident.id}\n"
            f"User: {shown_user}\n"
            f"Resolved at: {resolved_at}"
        )
        await notify_all(text_out, title="SOS Resolved", priority="default", tags="white_check_mark")
    return ResolveResponse(incident_id=incident.id, status="RESOLVED", resolved_at=resolved_at)


@app.post("/sos/{incident_id}/identity", response_model=IdentityOut)
async def submit_identity(
    incident_id: str, payload: IdentitySubmitRequest, session: SessionDep
) -> IdentityOut:
    """Attach an optional ID reference to an active SOS for responder review.

    Only the masked reference (last 4 characters) is stored. The full value is
    sent to the selected provider, if any, and is never saved or logged.
    """
    incident = session.get(db.Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if incident.status != "ACTIVE":
        raise HTTPException(status_code=409, detail="Incident is not active")
    if not resolve_token_matches(incident, payload.resolve_token):
        raise HTTPException(status_code=403, detail="Invalid request")
    if incident.identity_status in ("pending", "verified"):
        raise HTTPException(status_code=409, detail="An ID is already attached to this incident")

    provider = get_provider(payload.provider)
    # Providers run without blocking the event loop when they make network calls.
    status, provider_name = await asyncio.to_thread(
        provider.submit, incident.id, payload.id_type, payload.id_reference
    )
    incident.identity_status = status
    incident.identity_provider = provider_name or provider.name
    incident.identity_id_type = payload.id_type
    incident.identity_reference_masked = mask_reference(payload.id_reference)
    incident.identity_submitted_at = db.utcnow()
    incident.identity_reviewed_at = db.utcnow() if status in ("verified", "rejected") else None
    session.commit()
    logger.info("Identity attached: id=%s provider=%s status=%s", incident.id, incident.identity_provider, status)
    return identity_out(incident)


@app.post("/sos/{incident_id}/identity/review", response_model=IdentityOut)
def review_identity(
    incident_id: str, payload: IdentityReviewRequest, session: SessionDep, _responder: ResponderDep
) -> IdentityOut:
    """Responder marks a pending ID as verified or rejected (dashboard action)."""
    incident = session.get(db.Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if incident.identity_status != "pending":
        raise HTTPException(status_code=409, detail="No pending ID to review")
    incident.identity_status = payload.decision
    incident.identity_reviewed_at = db.utcnow()
    session.commit()
    logger.info("Identity reviewed: id=%s decision=%s", incident.id, payload.decision)
    return identity_out(incident)


@app.get("/sos/active", response_model=list[IncidentOut])
def list_active(session: SessionDep, _responder: ResponderDep) -> list[IncidentOut]:
    incidents = (
        session.execute(
            select(db.Incident)
            .where(db.Incident.status == "ACTIVE")
            .options(selectinload(db.Incident.breadcrumbs))
            .order_by(db.Incident.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [incident_to_out(incident) for incident in incidents]


@app.get("/sos/{incident_id}", response_model=IncidentOut)
def get_incident(incident_id: str, session: SessionDep, _responder: ResponderDep) -> IncidentOut:
    incident = session.execute(
        select(db.Incident)
        .where(db.Incident.id == incident_id)
        .options(selectinload(db.Incident.breadcrumbs))
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident_to_out(incident)


@app.get("/sos/{incident_id}/status", response_model=IncidentStatusOut)
def get_incident_status(incident_id: str, resolve_token: str, session: SessionDep) -> IncidentStatusOut:
    """Student status poll: acknowledgement, point count, and last location time."""
    incident = session.execute(
        select(db.Incident)
        .where(db.Incident.id == incident_id)
        .options(selectinload(db.Incident.breadcrumbs))
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if not resolve_token_matches(incident, resolve_token):
        raise HTTPException(status_code=403, detail="Invalid request")
    points = incident.breadcrumbs
    return IncidentStatusOut(
        incident_id=incident.id,
        status="RESOLVED" if incident.status == "RESOLVED" else "ACTIVE",
        acknowledged_at=db.iso_utc(incident.acknowledged_at),
        acknowledged_by=incident.acknowledged_by,
        points_recorded=len(points),
        last_location_at=db.iso_utc(points[-1].created_at) if points else None,
    )


@app.post("/sos/{incident_id}/acknowledge", response_model=IncidentOut)
def acknowledge_incident(
    incident_id: str, session: SessionDep, responder: ResponderDep
) -> IncidentOut:
    """Responder marks an active incident as seen on the dashboard."""
    incident = session.execute(
        select(db.Incident)
        .where(db.Incident.id == incident_id)
        .options(selectinload(db.Incident.breadcrumbs))
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if incident.status != "ACTIVE":
        raise HTTPException(status_code=409, detail="Incident is not active")
    if incident.acknowledged_at is None:
        incident.acknowledged_at = db.utcnow()
        incident.acknowledged_by = str(responder.get("sub") or "responder")[:80]
        session.commit()
        logger.info("Incident acknowledged: id=%s by=%s", incident.id, incident.acknowledged_by)
    return incident_to_out(incident)


@app.post("/sos/{incident_id}/responder-resolve", response_model=ResolveResponse)
async def responder_resolve_incident(
    incident_id: str, session: SessionDep, _responder: ResponderDep
) -> ResolveResponse:
    """Responder closes an active incident from the dashboard (no PIN needed)."""
    incident = session.get(db.Incident, incident_id)
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    if incident.status != "ACTIVE":
        raise HTTPException(status_code=409, detail="Incident is already resolved")
    now = db.utcnow()
    incident.status = "RESOLVED"
    incident.resolved_at = now
    incident.failed_attempts = 0
    incident.locked_until = None
    incident.resolve_token_hash = None
    session.commit()
    logger.info(
        "SOS resolved by responder: id=%s%s",
        incident.id,
        " (test drill, no alert)" if incident.is_drill else "",
    )
    resolved_at = db.iso_utc(now) or ""
    if not incident.is_drill:
        shown_user = "[hidden - see dashboard]" if REDACT_LABELS else incident.user_label
        text_out = (
            f"[SOS RESOLVED] ID: {incident.id}\n"
            f"User: {shown_user}\n"
            f"Resolved at: {resolved_at} (by responder)"
        )
        await notify_all(text_out, title="SOS Resolved", priority="default", tags="white_check_mark")
    return ResolveResponse(incident_id=incident.id, status="RESOLVED", resolved_at=resolved_at)
