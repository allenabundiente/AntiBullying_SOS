"""Student safety chat: optional Gemini answer with a built-in guide fallback.

NON-EMERGENCY DEMO SOFTWARE. This chat gives general guidance only. It is not
an emergency service, a counselor, or a source of legal or medical advice.

- With GEMINI_API_KEY set, calls the Gemini API free tier (server-side only;
  the key never goes to the phone or to the browser).
- Without a key, or when the call fails, returns a short built-in safety guide.
- Chat messages are not saved in the database or written to logs.
- Nearby police stations come from OpenStreetMap (Overpass API), no API key.
"""

from __future__ import annotations

import asyncio
import logging
import math
import os
import time
from typing import Any

import httpx

logger = logging.getLogger("sos.chatbot")

DISCLAIMER = (
    "This chat gives general guidance, not medical or legal advice. "
    "For immediate danger, call 911 or use the SOS buttons."
)

DEFAULT_GEMINI_MODEL = "gemini-3.8-flash"
DEFAULT_OVERPASS_URLS = (
    "https://overpass.openstreetmap.fr/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
    "https://overpass-api.de/api/interpreter",
)
NEARBY_RADIUS_M = 3000
NEARBY_LIMIT = 5
NEARBY_CACHE_SECONDS = 120.0

_nearby_cache: dict[tuple[float, float], tuple[float, list[dict[str, Any]]]] = {}

SYSTEM_PROMPT = """You are SOS Buddy, a calm and caring safety helper for students in Philippine schools.
Answer in short, simple English (or the language the student uses if it is clear).
Rules:
1. Never diagnose. If asked "Am I being bullied?", say only the student can describe their experience, then give 2-4 common signs and say it is not their fault.
2. If there is any sign of immediate danger (weapon, violence, being followed right now, self-harm, suicide), tell them to call 911 or PNP 117, use the app's SOS buttons, and go to a safe place with other people. Be direct and brief.
3. Encourage telling a trusted adult, parent, guardian, teacher, school counselor, or guidance office.
4. Do not ask for or repeat full names, student IDs, addresses, school names, or other personal details. Warn them not to share private details.
5. For nearby help, use ONLY the OpenStreetMap places listed in the context. Never invent a police station, barangay hall, phone number, address, or distance. If no places are listed, say the map did not find one and tell them to call 911 or use the saved campus security or barangay number in the app.
6. Do not give legal advice or promise confidentiality. Do not produce graphic, violent, or sexual content.
7. Keep the answer under 160 words. Use simple numbered steps when giving actions.
"""

EMERGENCY_PHRASES = (
    "kill myself",
    "end my life",
    "suicide",
    "self harm",
    "self-harm",
    "severely hurt",
    "weapon",
    "knife",
    "gun",
    "stab",
    "attacking me",
    "attacked me",
    "hitting me",
    "hurting me now",
    "following me now",
    "chasing me",
    "rape",
    "sexual assault",
)
BULLYING_WORDS = (
    "bully",
    "bullying",
    "bullied",
    "teasing me",
    "making fun of me",
    "threaten",
    "spread lies",
    "rumor",
    "rumour",
    "cyber",
    "online message",
    "mean message",
    "blackmail",
    "embarrass",
    "hurt me",
)
FOLLOWED_WORDS = ("follow", "following", "stalk", "stalking", "stranger", "walking home", "unsafe")
NEARBY_WORDS = ("nearby", "near me", "enforcer", "police", "barangay", "tanod", "station", "safe place")


def gemini_enabled() -> bool:
    return bool((os.getenv("GEMINI_API_KEY") or "").strip())


def _text(value: Any) -> str:
    return value.lower() if isinstance(value, str) else ""


def is_emergency(message: str) -> bool:
    text = _text(message)
    return any(phrase in text for phrase in EMERGENCY_PHRASES)


def _haversine_m(lat1: float, lng1: float, lat2: float, lng2: float) -> int:
    radius = 6_371_000.0
    p1 = math.radians(lat1)
    p2 = math.radians(lat2)
    d_phi = p2 - p1
    d_lambda = math.radians(lng2 - lng1)
    a = math.sin(d_phi / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(d_lambda / 2) ** 2
    return int(2 * radius * math.asin(math.sqrt(a)))


def _overpass_urls() -> list[str]:
    urls: list[str] = []
    custom = (os.getenv("OVERPASS_URL") or "").strip()
    if custom:
        urls.append(custom)
    urls.extend(DEFAULT_OVERPASS_URLS)
    return urls


def _parse_nearby(elements: list[Any], lat: float, lng: float) -> list[dict[str, Any]]:
    places: list[dict[str, Any]] = []
    for item in elements:
        if not isinstance(item, dict):
            continue
        tags = item.get("tags") if isinstance(item.get("tags"), dict) else {}
        point_lat = item.get("lat")
        point_lng = item.get("lon")
        if point_lat is None or point_lng is None:
            center = item.get("center")
            if isinstance(center, dict):
                point_lat = center.get("lat")
                point_lng = center.get("lon")
        if not isinstance(point_lat, (int, float)) or not isinstance(point_lng, (int, float)):
            continue
        street = str(tags.get("addr:street") or "").strip()
        name = str(tags.get("name") or "").strip()
        if not name:
            name = "Police post" + (f" near {street}" if street else " (unnamed on map)")
        places.append(
            {
                "name": name[:120],
                "address": street[:160] or None,
                "distance_m": _haversine_m(lat, lng, float(point_lat), float(point_lng)),
                "lat": float(point_lat),
                "lng": float(point_lng),
                "osm_link": f"https://www.openstreetmap.org/?mlat={point_lat}&mlon={point_lng}#map=17/{point_lat}/{point_lng}",
                "source": "OpenStreetMap",
            }
        )
    places.sort(key=lambda place: place["distance_m"])
    return places[:NEARBY_LIMIT]


async def find_nearby_help(lat: float, lng: float) -> list[dict[str, Any]]:
    """Find nearby police stations from OpenStreetMap. Never raises."""
    key = (round(lat, 3), round(lng, 3))
    cached = _nearby_cache.get(key)
    now = time.monotonic()
    if cached is not None and now - cached[0] < NEARBY_CACHE_SECONDS:
        return cached[1]

    query = (
        "[out:json][timeout:10];("
        f'node["amenity"="police"](around:{NEARBY_RADIUS_M},{lat},{lng});'
        f'way["amenity"="police"](around:{NEARBY_RADIUS_M},{lat},{lng});'
        f'relation["amenity"="police"](around:{NEARBY_RADIUS_M},{lat},{lng});'
        f");out center tags {NEARBY_LIMIT * 4};"
    )
    headers = {
        "User-Agent": os.getenv(
            "NOMINATIM_USER_AGENT", "BullyingSOSPrototype/1.0 (non-emergency demo)"
        )
    }
    places: list[dict[str, Any]] = []
    async with httpx.AsyncClient(timeout=8.0) as client:
        for url in _overpass_urls():
            try:
                response = await client.post(url, data={"data": query}, headers=headers)
                if response.status_code != 200:
                    logger.warning("Overpass endpoint returned HTTP %s", response.status_code)
                    continue
                data = response.json()
                elements = data.get("elements") if isinstance(data, dict) else None
                if isinstance(elements, list):
                    places = _parse_nearby(elements, lat, lng)
                    break
            except Exception as exc:  # noqa: BLE001 - try the next mirror
                logger.warning("Overpass request failed (%s); trying next mirror", type(exc).__name__)
                continue
    if len(_nearby_cache) > 300:
        _nearby_cache.clear()
    _nearby_cache[key] = (time.monotonic(), places)
    return places


def _nearby_sentence(nearby: list[dict[str, Any]]) -> str:
    if not nearby:
        return ""
    parts = []
    for place in nearby[:3]:
        distance = place["distance_m"]
        far = f"{distance} m" if distance < 1000 else f"{distance / 1000:.1f} km"
        parts.append(f"{place['name']} (about {far} away)")
    return " Nearby help from OpenStreetMap: " + "; ".join(parts) + ". Tap a place to open it in the map."


def guide_reply(message: str, nearby: list[dict[str, Any]]) -> tuple[str, bool]:
    """Built-in safety guide used when Gemini is not available."""
    text = _text(message)
    emergency = is_emergency(text)

    if emergency or any(word in text for word in ("danger", "unsafe now", "help me now")):
        reply = (
            "Your safety comes first. If you are in danger now: call 911 or PNP 117, use the "
            "Silent SOS or Loud Alarm + SOS button in this app, and move to a safe place with "
            "other people. Tell a trusted adult or your school guidance office as soon as you can. "
            "You do not have to handle this alone."
        )
    elif any(word in text for word in BULLYING_WORDS) or "am i being bullied" in text:
        reply = (
            "I am sorry this is happening. Only you can say how you feel, but bullying often "
            "means someone hurts, threatens, or embarrasses you on purpose again and again, "
            "including online. It is not your fault. Try these steps: 1) Tell a trusted adult, "
            "parent, teacher, or school guidance office. 2) Save screenshots or notes with dates. "
            "3) Stay near other people. 4) Use Silent SOS or Call/SMS in this app if you feel "
            "unsafe. You can ask me more about your situation."
        )
    elif any(word in text for word in FOLLOWED_WORDS):
        reply = (
            "If you think someone is following you: go to a busy, well-lit place with people, "
            "such as a store, school guard house, or barangay hall. Do not go home alone and do "
            "not confront the person. Call 911, PNP 117, or a trusted adult. If you can, use "
            "Silent SOS in this app so responders can see your location."
        )
    elif any(word in text for word in NEARBY_WORDS):
        reply = (
            "For nearby help, call 911 or PNP 117, or use the Call Campus Security and Call "
            "Barangay Desk buttons on the home screen. If you allow location, I can also show "
            "police stations near you from OpenStreetMap."
        )
    else:
        reply = (
            "I can help with questions about bullying, feeling unsafe, or being followed. Tell "
            "me what is happening in your own words. Do not type your full name, ID, or private "
            "details. If you are in danger right now, call 911 and use the SOS buttons."
        )

    reply += _nearby_sentence(nearby)
    return reply, emergency


def build_gemini_prompt(message: str, nearby: list[dict[str, Any]]) -> str:
    if nearby:
        lines = ["Nearby places from OpenStreetMap (use only these; do not invent others):"]
        for place in nearby:
            detail = f"- {place['name']}, about {place['distance_m']} m away"
            if place.get("address"):
                detail += f", on {place['address']}"
            lines.append(detail)
        context = "\n".join(lines)
    else:
        context = "No nearby police station was found from OpenStreetMap. Do not invent one."
    return f"Student question: {message}\n\n{context}"


async def ask_gemini(message: str, nearby: list[dict[str, Any]]) -> str | None:
    """Call the Gemini API free tier. Returns None on any failure (never raises)."""
    key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if not key:
        return None
    model = (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    payload = {
        "system_instruction": {"parts": [{"text": SYSTEM_PROMPT}]},
        "contents": [{"role": "user", "parts": [{"text": build_gemini_prompt(message, nearby)}]}],
        "generationConfig": {"temperature": 0.3, "maxOutputTokens": 380},
    }
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            response = await client.post(
                url,
                headers={"x-goog-api-key": key, "Content-Type": "application/json"},
                json=payload,
            )
        if response.status_code != 200:
            logger.warning("Gemini returned HTTP %s; using the built-in guide", response.status_code)
            return None
        data = response.json()
        candidates = data.get("candidates") if isinstance(data, dict) else None
        if not isinstance(candidates, list) or not candidates:
            return None
        content = candidates[0].get("content") if isinstance(candidates[0], dict) else None
        parts = content.get("parts") if isinstance(content, dict) else None
        if not isinstance(parts, list):
            return None
        reply = "".join(str(part.get("text") or "") for part in parts if isinstance(part, dict)).strip()
        return reply[:1500] if reply else None
    except Exception as exc:  # noqa: BLE001 - never fail the chat because of the provider
        logger.warning("Gemini request failed (%s); using the built-in guide", type(exc).__name__)
        return None


async def answer_question(message: str, lat: float | None, lng: float | None) -> dict[str, Any]:
    nearby: list[dict[str, Any]] = []
    if lat is not None and lng is not None:
        nearby = await find_nearby_help(lat, lng)

    reply: str | None = None
    if gemini_enabled():
        reply = await ask_gemini(message, nearby)

    if reply:
        mode = "gemini"
    else:
        reply, _ = guide_reply(message, nearby)
        mode = "guide"
    return {
        "reply": reply,
        "mode": mode,
        "emergency": is_emergency(message),
        "nearby": nearby,
    }
