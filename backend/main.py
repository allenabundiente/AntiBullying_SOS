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


START_RATE_LIMIT = env_int("START_RATE_LIMIT_PER_MINUTE", 5)
RETENTION_HOURS = env_float("BREADCRUMB_RETENTION_HOURS", 24.0)
RESOLVE_MAX_ATTEMPTS = env_int("RESOLVE_MAX_ATTEMPTS", 5)
RESOLVE_LOCKOUT_SECONDS = env_int("RESOLVE_LOCKOUT_SECONDS", 60)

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


# --------------------------------------------------------------------------- #
# Schemas
# --------------------------------------------------------------------------- #


class SOSStartRequest(BaseModel):
    user_label: str = Field(min_length=1, max_length=60)
    mode: Literal["silent", "alarm"]
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    pin: str = Field(min_length=4, max_length=8, pattern=r"^\d{4,8}$")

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


class ResolveResponse(BaseModel):
    incident_id: str
    status: str
    resolved_at: str


class BreadcrumbOut(BaseModel):
    lat: float
    lng: float
    accuracy: float | None
    ts: str


class IncidentOut(BaseModel):
    incident_id: str
    user_label: str
    mode: Literal["silent", "alarm"]
    status: Literal["ACTIVE", "RESOLVED"]
    address: str
    maps_link: str
    lat: float
    lng: float
    created_at: str
    resolved_at: str | None
    breadcrumbs: list[BreadcrumbOut]


class HealthResponse(BaseModel):
    status: str
    time: str
    database: str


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
        status="RESOLVED" if incident.status == "RESOLVED" else "ACTIVE",
        address=incident.address,
        maps_link=incident.maps_link,
        lat=incident.lat,
        lng=incident.lng,
        created_at=db.iso_utc(incident.created_at) or "",
        resolved_at=db.iso_utc(incident.resolved_at),
        breadcrumbs=points,
    )


def new_incident_id(session: Session) -> str:
    for _ in range(10):
        candidate = uuid.uuid4().hex[:8]
        if session.get(db.Incident, candidate) is None:
            return candidate
    raise HTTPException(status_code=503, detail="Could not allocate an incident id. Try again.")


def client_ip(request: Request) -> str:
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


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
    )


@app.get("/dashboard", include_in_schema=False)
def dashboard() -> FileResponse:
    return FileResponse(
        BASE_DIR / "static" / "dashboard.html",
        media_type="text/html",
        headers={"Cache-Control": "no-store"},
    )


@app.post("/sos/start", response_model=SOSStartResponse, status_code=201)
async def start_sos(payload: SOSStartRequest, request: Request, session: SessionDep) -> SOSStartResponse:
    allowed, retry_after = start_limiter.check(client_ip(request))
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

    alert_text = build_alert_text(payload.mode, incident_id, payload.user_label, address, link)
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
    session.commit()
    logger.info("SOS resolved: id=%s", incident.id)

    resolved_at = db.iso_utc(now) or ""
    text_out = (
        f"[SOS RESOLVED] ID: {incident.id}\n"
        f"User: {incident.user_label}\n"
        f"Resolved at: {resolved_at}"
    )
    await notify_all(text_out, title="SOS Resolved", priority="default", tags="white_check_mark")
    return ResolveResponse(incident_id=incident.id, status="RESOLVED", resolved_at=resolved_at)


@app.get("/sos/active", response_model=list[IncidentOut])
def list_active(session: SessionDep) -> list[IncidentOut]:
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
def get_incident(incident_id: str, session: SessionDep) -> IncidentOut:
    incident = session.execute(
        select(db.Incident)
        .where(db.Incident.id == incident_id)
        .options(selectinload(db.Incident.breadcrumbs))
    ).scalar_one_or_none()
    if incident is None:
        raise HTTPException(status_code=404, detail="Incident not found")
    return incident_to_out(incident)
