"""Responder login and signed session tokens (HS256 JWT using the stdlib).

Credentials come from backend/.env:
    RESPONDER_USERNAME=responder
    RESPONDER_PASSWORD=<password>            # simple demo option
    RESPONDER_PASSWORD_HASH=<bcrypt hash>    # preferred
    JWT_SECRET=<long random string>          # needed to keep sessions after restart
    RESPONDER_TOKEN_MINUTES=480

No default password is hardcoded. If no password or hash is set, login is
disabled and the API returns 503.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import logging
import os
import secrets
import time
from typing import Any

from passlib.context import CryptContext

logger = logging.getLogger("sos.auth")

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

_env_secret = (os.getenv("JWT_SECRET") or "").strip()
if _env_secret:
    _JWT_SECRET = _env_secret.encode("utf-8")
    JWT_SECRET_IS_EPHEMERAL = False
else:
    _JWT_SECRET = secrets.token_urlsafe(48).encode("utf-8")
    JWT_SECRET_IS_EPHEMERAL = True


def login_configured() -> bool:
    return bool((os.getenv("RESPONDER_PASSWORD_HASH") or "").strip() or (os.getenv("RESPONDER_PASSWORD") or "").strip())


def token_minutes() -> int:
    try:
        value = int(os.getenv("RESPONDER_TOKEN_MINUTES", "") or 480)
        return max(5, min(value, 24 * 60))
    except ValueError:
        return 480


def hash_secret(secret: str) -> str:
    return pwd_context.hash(secret)


def verify_secret(secret: str, secret_hash: str) -> bool:
    try:
        return pwd_context.verify(secret, secret_hash)
    except Exception:  # noqa: BLE001 - bad hash format is treated as a failed match
        return False


def verify_credentials(username: str, password: str) -> bool:
    """Check the responder username and password without leaking which failed."""
    if not login_configured():
        return False
    expected_user = (os.getenv("RESPONDER_USERNAME") or "responder").strip()
    user_ok = hmac.compare_digest(username.strip().encode("utf-8"), expected_user.encode("utf-8"))
    password_hash = (os.getenv("RESPONDER_PASSWORD_HASH") or "").strip()
    if password_hash:
        try:
            pass_ok = pwd_context.verify(password, password_hash)
        except Exception:  # noqa: BLE001 - bad hash format is treated as a failed login
            pass_ok = False
    else:
        expected_pass = (os.getenv("RESPONDER_PASSWORD") or "").strip()
        pass_ok = bool(expected_pass) and hmac.compare_digest(password.encode("utf-8"), expected_pass.encode("utf-8"))
    return user_ok and pass_ok


def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(text: str) -> bytes | None:
    try:
        padding = "=" * (-len(text) % 4)
        return base64.urlsafe_b64decode(text + padding)
    except Exception:  # noqa: BLE001
        return None


def _sign(signing_input: bytes) -> str:
    digest = hmac.new(_JWT_SECRET, signing_input, hashlib.sha256).digest()
    return _b64url_encode(digest)


def create_access_token(subject: str, role: str = "responder") -> tuple[str, int]:
    """Return (token, expires_in_seconds)."""
    now = int(time.time())
    minutes = token_minutes()
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {"sub": subject, "role": role, "iat": now, "exp": now + minutes * 60}
    header_part = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    payload_part = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signature = _sign(f"{header_part}.{payload_part}".encode("ascii"))
    return f"{header_part}.{payload_part}.{signature}", minutes * 60


def verify_access_token(token: str) -> dict[str, Any] | None:
    """Return the token payload when valid, else None."""
    parts = token.split(".")
    if len(parts) != 3:
        return None
    header_part, payload_part, signature = parts
    expected = _sign(f"{header_part}.{payload_part}".encode("ascii"))
    if not hmac.compare_digest(signature.encode("ascii"), expected.encode("ascii")):
        return None
    raw_header = _b64url_decode(header_part)
    raw_payload = _b64url_decode(payload_part)
    if raw_header is None or raw_payload is None:
        return None
    try:
        header = json.loads(raw_header)
        payload = json.loads(raw_payload)
    except (ValueError, UnicodeDecodeError):
        return None
    if not isinstance(header, dict) or header.get("alg") != "HS256" or header.get("typ") != "JWT":
        return None
    if not isinstance(payload, dict) or payload.get("role") not in ("responder", "student"):
        return None
    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or exp <= time.time():
        return None
    return payload
