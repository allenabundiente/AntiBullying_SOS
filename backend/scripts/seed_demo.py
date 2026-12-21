"""Create two demo incidents for local demos. Run from backend/:

    .venv/bin/python scripts/seed_demo.py

NON-EMERGENCY DEMO SOFTWARE. Uses fixed demo data and demo PINs that are
printed to the terminal for the demo only. Never use these PINs for real use.
"""


from __future__ import annotations

import sys
import uuid
from datetime import timedelta
from pathlib import Path

from passlib.context import CryptContext

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import database as db  # noqa: E402

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def add_incident(session, label: str, mode: str, pin: str, lat: float, lng: float, points: int) -> str:
    incident_id = uuid.uuid4().hex[:8]
    now = db.utcnow()
    incident = db.Incident(
        id=incident_id,
        user_label=label,
        mode=mode,
        status="ACTIVE",
        pin_hash=pwd_context.hash(pin),
        address=f"{lat:.4f}, {lng:.4f} (demo coordinates)",
        lat=lat,
        lng=lng,
        maps_link=f"https://www.openstreetmap.org/?mlat={lat}&mlon={lng}#map=18/{lat}/{lng}",
        created_at=now,
        failed_attempts=0,
        identity_status="none",
    )
    for index in range(points):
        incident.breadcrumbs.append(
            db.Breadcrumb(
                lat=lat + index * 0.0004,
                lng=lng + index * 0.0003,
                accuracy=12.0,
                created_at=now - timedelta(seconds=15 * (points - index - 1)),
            )
        )
    session.add(incident)
    session.commit()
    return incident_id


def main() -> None:
    db.init_db()
    with db.SessionLocal() as session:
        alarm_id = add_incident(session, "Grade 9 - Ana (demo)", "alarm", "2580", 14.6510, 121.1040, 3)
        silent_id = add_incident(session, "Grade 10 - Ben (demo)", "silent", "3691", 14.6555, 121.1085, 2)
    print("Demo incidents created (non-emergency demo data):")
    print(f"  alarm  {alarm_id}  PIN 2580  label 'Grade 9 - Ana (demo)'")
    print(f"  silent {silent_id}  PIN 3691  label 'Grade 10 - Ben (demo)'")


if __name__ == "__main__":
    main()
