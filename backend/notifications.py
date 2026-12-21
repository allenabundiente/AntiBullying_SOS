"""External calls: Nominatim reverse geocoding, Telegram and ntfy.sh alerts.

Every function fails soft. A network problem never blocks an SOS from being
recorded; the alert is simply skipped or the raw coordinates are used.
"""

from __future__ import annotations

import asyncio
import logging
import os
import time
from typing import Any

import httpx

logger = logging.getLogger("sos.notifications")

# --- Nominatim rate limit: at most 1 request per second (server-side rule). ---
_NOMINATIM_MIN_INTERVAL = 1.0
_nominatim_lock = asyncio.Lock()
_nominatim_last_request = 0.0


def _env_float(name: str, default: float) -> float:
    try:
        return float(os.getenv(name, "") or default)
    except ValueError:
        return default


def raw_coordinates(lat: float, lng: float) -> str:
    return f"{lat:.6f}, {lng:.6f} (raw coordinates)"


def maps_link(lat: float, lng: float) -> str:
    return f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=18/{lat}/{lng}"


async def reverse_geocode(lat: float, lng: float) -> str:
    """Return a human-readable address, or raw coordinates on any failure."""
    global _nominatim_last_request
    params = {"format": "jsonv2", "lat": str(lat), "lon": str(lng), "zoom": "18"}
    headers = {
        "User-Agent": os.getenv(
            "NOMINATIM_USER_AGENT", "BullyingSOSPrototype/1.0 (non-emergency demo)"
        ),
        "Accept-Language": "en",
    }
    timeout = _env_float("NOMINATIM_TIMEOUT_SECONDS", 4.0)

    try:
        # Serialise requests and keep at least 1 second between them.
        async with _nominatim_lock:
            wait = _NOMINATIM_MIN_INTERVAL - (time.monotonic() - _nominatim_last_request)
            if wait > 0:
                await asyncio.sleep(wait)
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.get(
                    "https://nominatim.openstreetmap.org/reverse",
                    params=params,
                    headers=headers,
                )
            _nominatim_last_request = time.monotonic()
        if response.status_code != 200:
            logger.warning("Nominatim returned HTTP %s; using raw coordinates", response.status_code)
            return raw_coordinates(lat, lng)
        data: dict[str, Any] = response.json()
        address = data.get("display_name")
        if isinstance(address, str) and address.strip():
            return address.strip()[:500]
    except Exception as exc:  # noqa: BLE001 - any failure falls back to coordinates
        logger.warning("Reverse geocoding failed: %s", exc)
    return raw_coordinates(lat, lng)


def build_alert_text(
    mode: str, incident_id: str, user_label: str, address: str, link: str, redact_label: bool = False
) -> str:
    """Notification format: [SOS - SILENT|ALARM] ID, label, address, OSM link.

    When REDACT_LABEL_IN_ALERTS is on, the student label is replaced by a
    generic line so third-party channels do not show names.
    """
    shown_user = "[hidden - see dashboard]" if redact_label else user_label
    return (
        f"[SOS - {mode.upper()}] ID: {incident_id}\n"
        f"User: {shown_user}\n"
        f"Address: {address}\n"
        f"Map: {link}"
    )


async def send_telegram(text: str) -> bool:
    token = (os.getenv("TELEGRAM_BOT_TOKEN") or "").strip()
    chat_id = (os.getenv("TELEGRAM_CHAT_ID") or "").strip()
    if not token or not chat_id:
        return False
    url = f"https://api.telegram.org/bot{token}/sendMessage"
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(
                url,
                json={"chat_id": chat_id, "text": text, "disable_web_page_preview": False},
            )
        if response.status_code != 200:
            logger.warning("Telegram returned HTTP %s", response.status_code)
            return False
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("Telegram notification failed: %s", exc)
        return False


async def send_ntfy(text: str, title: str, priority: str = "high", tags: str = "rotating_light") -> bool:
    topic = (os.getenv("NTFY_TOPIC") or "").strip()
    if not topic:
        return False
    server = (os.getenv("NTFY_SERVER") or "https://ntfy.sh").rstrip("/")
    headers = {
        "Title": title,
        "Priority": priority,
        "Tags": tags,
        "Content-Type": "text/plain; charset=utf-8",
    }
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.post(f"{server}/{topic}", content=text.encode("utf-8"), headers=headers)
        if response.status_code // 100 != 2:
            logger.warning("ntfy returned HTTP %s", response.status_code)
            return False
        return True
    except Exception as exc:  # noqa: BLE001
        logger.warning("ntfy notification failed: %s", exc)
        return False


async def notify_all(text: str, title: str, priority: str = "high", tags: str = "rotating_light") -> dict[str, bool]:
    """Send to every configured channel at the same time. Unset channels are skipped."""
    telegram_result, ntfy_result = await asyncio.gather(
        send_telegram(text),
        send_ntfy(text, title=title, priority=priority, tags=tags),
        return_exceptions=True,
    )
    return {
        "telegram": telegram_result is True,
        "ntfy": ntfy_result is True,
    }
