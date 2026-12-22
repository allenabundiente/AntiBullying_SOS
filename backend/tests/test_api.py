"""Basic API checks for the Anti-Bullying SOS prototype.

Run from backend/:
    .venv/bin/python tests/test_api.py

Uses a temporary SQLite database, a test responder login, and stubbed network
calls, so it needs no internet connection and does not touch backend/sos.db.
"""

from __future__ import annotations

import os
import sys
import tempfile
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

_tmp_db = Path(tempfile.mkdtemp(prefix="sos-test-")) / "test.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp_db}"
os.environ["RESPONDER_USERNAME"] = "responder"
os.environ["RESPONDER_PASSWORD"] = "test-password"
os.environ.pop("RESPONDER_PASSWORD_HASH", None)
os.environ["JWT_SECRET"] = "test-jwt-secret-for-unit-tests-only"
os.environ["LOGIN_RATE_LIMIT_PER_MINUTE"] = "10"
os.environ["GEMINI_API_KEY"] = ""

from fastapi.testclient import TestClient  # noqa: E402

import chatbot  # noqa: E402
import main  # noqa: E402

sent_alerts: list[str] = []


async def fake_reverse_geocode(lat: float, lng: float) -> str:
    return f"Test address ({lat:.4f}, {lng:.4f})"


async def fake_notify_all(text: str, title: str, priority: str = "high", tags: str = "rotating_light") -> dict[str, bool]:
    sent_alerts.append(text)
    return {"telegram": False, "ntfy": False}


main.reverse_geocode = fake_reverse_geocode
main.notify_all = fake_notify_all


async def fake_find_nearby_help(lat: float, lng: float) -> list[dict[str, object]]:
    return [
        {
            "name": "Test Police Station",
            "address": "Test Street",
            "distance_m": 420,
            "lat": lat + 0.001,
            "lng": lng + 0.001,
            "osm_link": f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}",
            "source": "OpenStreetMap",
        }
    ]


chatbot.find_nearby_help = fake_find_nearby_help


def start_payload(
    pin: str = "2580", mode: str = "silent", label: str = "Grade 9 - Ana", is_drill: bool = False
) -> dict[str, object]:
    return {
        "user_label": label,
        "mode": mode,
        "lat": 14.651,
        "lng": 121.104,
        "pin": pin,
        "is_drill": is_drill,
    }


def check(name: str, condition: bool) -> None:
    if not condition:
        raise AssertionError(f"FAIL: {name}")
    print(f"ok - {name}")


def run() -> None:
    with TestClient(main.app) as client:
        health = client.get("/health")
        check("health 200", health.status_code == 200)
        body = health.json()
        check("health fields", body["status"] == "ok" and body["database"] == "ok")
        check("identity provider is manual", body["identity_provider"] == "manual")
        check("face match is off", body["face_match"] is False)

        # Root redirect stays relative so it works behind any host.
        root = client.get("/", follow_redirects=False)
        check("root redirect is relative", root.headers.get("location") == "/dashboard")

        # Dashboard HTML is a public shell with a login form; data needs login.
        dash = client.get("/dashboard")
        check("dashboard serves login form", dash.status_code == 200 and "Responder sign in" in dash.text)

        # Start an SOS with a device ID.
        device_one = {"X-Device-ID": "device-one-1234"}
        res = client.post("/sos/start", json=start_payload(), headers=device_one)
        check("start SOS 201", res.status_code == 201)
        data = res.json()
        incident_id = data["incident_id"]
        resolve_token = data["resolve_token"]
        check("start returns token and address", bool(resolve_token) and "Test address" in data["address"])
        check("alert uses full label by default", any("Grade 9 - Ana" in text for text in sent_alerts))

        # Breadcrumb update.
        res = client.post(f"/sos/{incident_id}/location", json={"lat": 14.652, "lng": 121.105, "accuracy": 10})
        check("location 200", res.status_code == 200 and res.json()["points_recorded"] == 2)

        # Responder login.
        res = client.get("/sos/active")
        check("active list needs login", res.status_code == 401)
        res = client.get(f"/sos/{incident_id}")
        check("incident needs login", res.status_code == 401)

        res = client.post("/auth/login", json={"username": "responder", "password": "wrong-password"})
        check("wrong login 401", res.status_code == 401)
        res = client.post("/auth/login", json={"username": "responder", "password": "test-password"})
        check("login 200", res.status_code == 200)
        login = res.json()
        check("login returns bearer token", login["token_type"] == "bearer" and len(login["access_token"]) > 20)
        auth = {"Authorization": f"Bearer {login['access_token']}"}

        res = client.get("/sos/active", headers={"Authorization": "Bearer bad.token.value"})
        check("tampered token 401", res.status_code == 401)

        # Login is disabled when no password is configured.
        os.environ["RESPONDER_PASSWORD"] = ""
        res = client.post("/auth/login", json={"username": "responder", "password": "test-password"})
        check("unconfigured login 503", res.status_code == 503)
        os.environ["RESPONDER_PASSWORD"] = "test-password"

        # Seeded accounts: DB responder login and student login.
        with main.db.SessionLocal() as session:
            session.add(
                main.db.Account(
                    username="dbr",
                    role="responder",
                    display_name="DB Responder",
                    secret_hash=main.auth.hash_secret("db-pass"),
                    active=True,
                )
            )
            session.add(
                main.db.Account(
                    username="ana",
                    role="student",
                    display_name="Grade 9 - Ana (demo)",
                    secret_hash=main.auth.hash_secret("2580"),
                    label="Grade 9 - Ana (demo)",
                    student_id="2026-00123",
                    trusted_contact="09171234567",
                    campus_security="09181234567",
                    barangay_desk="(02) 8123-4567",
                    active=True,
                )
            )
            session.commit()

        res = client.post("/auth/login", json={"username": "dbr", "password": "db-pass"})
        check("db responder login 200", res.status_code == 200 and res.json()["role"] == "responder")
        db_auth = {"Authorization": f"Bearer {res.json()['access_token']}"}
        check("db responder token reads active", client.get("/sos/active", headers=db_auth).status_code == 200)
        res = client.post("/auth/login", json={"username": "dbr", "password": "wrong"})
        check("db responder wrong password 401", res.status_code == 401)

        res = client.post("/auth/student-login", json={"username": "ana", "pin": "0000"})
        check("student wrong PIN 401", res.status_code == 401)
        res = client.post("/auth/student-login", json={"username": "ana", "pin": "2580"})
        check("student login 200", res.status_code == 200)
        student = res.json()
        check(
            "student profile",
            student["role"] == "student"
            and student["profile"]["label"] == "Grade 9 - Ana (demo)"
            and student["profile"]["student_id"] == "2026-00123",
        )
        res = client.get("/sos/active", headers={"Authorization": f"Bearer {student['access_token']}"})
        check("student token cannot read responder API", res.status_code == 403)
        res = client.post("/auth/student-login", json={"username": "nobody", "pin": "1234"})
        check("unknown student 401", res.status_code == 401)

        # Identity: consent and resolve_token are required; only the masked value is returned.
        res = client.post(
            f"/sos/{incident_id}/identity",
            json={
                "id_type": "student_id",
                "id_reference": "2026-0012345",
                "consent": False,
                "resolve_token": resolve_token,
            },
        )
        check("identity without consent 422", res.status_code == 422)

        res = client.post(
            f"/sos/{incident_id}/identity",
            json={
                "id_type": "student_id",
                "id_reference": "2026-0012345",
                "consent": True,
                "resolve_token": "wrong-token-1234567890",
            },
        )
        check("identity wrong resolve_token 403", res.status_code == 403)

        res = client.post(
            f"/sos/{incident_id}/identity",
            json={
                "id_type": "student_id",
                "id_reference": "2026-0012345",
                "consent": True,
                "resolve_token": resolve_token,
            },
        )
        check("identity submit 200", res.status_code == 200)
        ident = res.json()
        check("identity pending", ident["status"] == "pending" and ident["provider"] == "manual")
        check("identity masked", ident["reference_masked"] == "ending 2345")
        check("raw ID not returned", "0012345" not in res.text)

        res = client.post(
            f"/sos/{incident_id}/identity",
            json={
                "id_type": "student_id",
                "id_reference": "2026-0012345",
                "consent": True,
                "resolve_token": resolve_token,
            },
        )
        check("duplicate identity 409", res.status_code == 409)

        active = client.get("/sos/active", headers=auth).json()
        check("active list has identity", active[0]["identity"]["status"] == "pending")
        one = client.get(f"/sos/{incident_id}", headers=auth)
        check("get incident with login 200", one.status_code == 200 and one.json()["incident_id"] == incident_id)
        check("incident counts start point and update", len(one.json()["breadcrumbs"]) == 2)

        # Student status poll: acknowledgement, point count, and token check.
        res = client.get(f"/sos/{incident_id}/status", params={"resolve_token": "wrong-token-1234567890"})
        check("status wrong token 403", res.status_code == 403)
        res = client.get(f"/sos/{incident_id}/status", params={"resolve_token": resolve_token})
        check("status 200", res.status_code == 200)
        status_body = res.json()
        check(
            "status before ack",
            status_body["acknowledged_at"] is None and status_body["points_recorded"] == 2,
        )

        # Responder acknowledge: needs login, sets the timestamp once.
        res = client.post(f"/sos/{incident_id}/acknowledge")
        check("acknowledge needs login", res.status_code == 401)
        res = client.post(f"/sos/{incident_id}/acknowledge", headers=auth)
        check("acknowledge 200", res.status_code == 200)
        acked = res.json()
        check(
            "acknowledge saved",
            bool(acked["acknowledged_at"]) and acked["acknowledged_by"] == "responder",
        )
        res = client.get(f"/sos/{incident_id}/status", params={"resolve_token": resolve_token})
        check("status shows ack", bool(res.json()["acknowledged_at"]))

        # Responder resolve closes an incident without the student PIN.
        res = client.post(
            "/sos/start", json=start_payload(label="Responder Close"), headers={"X-Device-ID": "device-ack-5555"}
        )
        other_id = res.json()["incident_id"]
        other_token = res.json()["resolve_token"]
        res = client.post(f"/sos/{other_id}/responder-resolve")
        check("responder resolve needs login", res.status_code == 401)
        res = client.post(f"/sos/{other_id}/responder-resolve", headers=auth)
        check("responder resolve 200", res.status_code == 200 and res.json()["status"] == "RESOLVED")
        res = client.get(f"/sos/{other_id}/status", params={"resolve_token": other_token})
        check("status after resolve rejects cleared token", res.status_code == 403)
        active_ids = [item["incident_id"] for item in client.get("/sos/active", headers=auth).json()]
        check("resolved incident leaves active list", other_id not in active_ids)
        res = client.post(f"/sos/{other_id}/responder-resolve", headers=auth)
        check("responder resolve twice 409", res.status_code == 409)

        res = client.post(f"/sos/{incident_id}/identity/review", json={"decision": "verified"})
        check("identity review needs login", res.status_code == 401)
        res = client.post(f"/sos/{incident_id}/identity/review", json={"decision": "verified"}, headers=auth)
        check("identity review 200", res.status_code == 200 and res.json()["status"] == "verified")
        res = client.post(f"/sos/{incident_id}/identity/review", json={"decision": "rejected"}, headers=auth)
        check("second review 409", res.status_code == 409)

        # Resolve needs the PIN and the resolve_token.
        res = client.post(f"/sos/{incident_id}/resolve", json={"pin": "2580"})
        check("resolve without token 422", res.status_code == 422)
        res = client.post(
            f"/sos/{incident_id}/resolve", json={"pin": "2580", "resolve_token": "wrong-token-1234567890"}
        )
        check("resolve wrong token 403", res.status_code == 403)
        res = client.post(f"/sos/{incident_id}/resolve", json={"pin": "0000", "resolve_token": resolve_token})
        check("wrong PIN 403", res.status_code == 403 and res.json()["detail"] == "Invalid PIN")
        res = client.post(f"/sos/{incident_id}/resolve", json={"pin": "2580", "resolve_token": resolve_token})
        check("resolve 200", res.status_code == 200 and res.json()["status"] == "RESOLVED")
        res = client.post(f"/sos/{incident_id}/location", json={"lat": 14.653, "lng": 121.106})
        check("location after resolve 409", res.status_code == 409)

        # Rate limit is per device ID: 6 starts from one device -> 429,
        # a different device is not blocked.
        device_two = {"X-Device-ID": "device-two-5678"}
        codes = [client.post("/sos/start", json=start_payload(), headers=device_two).status_code for _ in range(6)]
        check("per-device limit allows 5", codes[:5] == [201] * 5)
        check("6th start from same device 429", codes[5] == 429)
        other = client.post("/sos/start", json=start_payload(), headers={"X-Device-ID": "device-three-9012"})
        check("other device not blocked", other.status_code == 201)

        # Clients without a device ID fall back to a per-IP limit.
        codes = [client.post("/sos/start", json=start_payload()).status_code for _ in range(6)]
        check("per-IP fallback allows 5", codes[:5] == [201] * 5)
        check("6th start without device 429", codes[5] == 429)

        # Redaction option hides the label in alerts.
        main.REDACT_LABELS = True
        sent_alerts.clear()
        res = client.post("/sos/start", json=start_payload(label="Hidden Name"), headers={"X-Device-ID": "device-four-3456"})
        check("redacted start 201", res.status_code == 201)
        check("alert label hidden when enabled", sent_alerts and "Hidden Name" not in sent_alerts[0])
        check("alert says hidden", sent_alerts and "[hidden - see dashboard]" in sent_alerts[0])
        main.REDACT_LABELS = False

        # Test drill: stored with is_drill=true and never sends Telegram/ntfy alerts.
        sent_alerts.clear()
        res = client.post(
            "/sos/start",
            json=start_payload(mode="alarm", label="Drill User", is_drill=True),
            headers={"X-Device-ID": "device-drill-7777"},
        )
        check("drill start 201", res.status_code == 201)
        drill = res.json()
        check("drill sends no start alert", sent_alerts == [])
        with_auth = client.get("/sos/active", headers=auth).json()
        drill_items = [item for item in with_auth if item["incident_id"] == drill["incident_id"]]
        check("active list marks drill", bool(drill_items) and drill_items[0]["is_drill"] is True)
        res = client.post(
            f"/sos/{drill['incident_id']}/resolve",
            json={"pin": "2580", "resolve_token": drill["resolve_token"]},
        )
        check("drill resolve 200", res.status_code == 200)
        check("drill sends no resolve alert", sent_alerts == [])

        # Safety chat works without a Gemini key (built-in guide, no auth needed).
        chat_headers = {"X-Device-ID": "device-chat-1111"}
        res = client.post("/chat", json={"message": "Am I being bullied?"}, headers=chat_headers)
        check("chat guide 200", res.status_code == 200)
        chat = res.json()
        check("chat uses guide without key", chat["mode"] == "guide" and chat["emergency"] is False)
        check("chat bullying reply", "not your fault" in chat["reply"].lower())
        check("chat has disclaimer", "not medical or legal advice" in chat["disclaimer"].lower())

        res = client.post(
            "/chat",
            json={"message": "Someone is following me with a knife. Is there a nearby police station?", "lat": 14.651, "lng": 121.104},
            headers={"X-Device-ID": "device-chat-2222"},
        )
        check("chat emergency 200", res.status_code == 200)
        urgent = res.json()
        check("chat marks emergency", urgent["emergency"] is True and "911" in urgent["reply"])
        check("chat returns nearby place", len(urgent["nearby"]) == 1 and urgent["nearby"][0]["name"] == "Test Police Station")
        check("chat mentions nearby", "Test Police Station" in urgent["reply"])

        res = client.post("/chat", json={"message": "   "}, headers={"X-Device-ID": "device-chat-3333"})
        check("chat blank message 422", res.status_code == 422)
        res = client.post("/chat", json={"message": "x" * 501}, headers={"X-Device-ID": "device-chat-3333"})
        check("chat long message 422", res.status_code == 422)

    print("All API checks passed.")


if __name__ == "__main__":
    run()
