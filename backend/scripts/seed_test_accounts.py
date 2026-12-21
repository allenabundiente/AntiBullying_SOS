"""Create or reset the demo test accounts. Run from backend/:

    .venv/bin/python scripts/seed_test_accounts.py

NON-EMERGENCY DEMO SOFTWARE. These are fixed TEST accounts for local demos
only. The script prints the credentials so testers can sign in. Change or
remove these accounts before any real use.

Accounts:
  responder / demo-responder-2026        (dashboard login)
  john      / 1234                       (dashboard login)
  ana       / PIN 2580                   (student profile)
  ben       / PIN 3691                   (student profile)
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

import auth  # noqa: E402
import database as db  # noqa: E402


def test_accounts() -> list[dict[str, object]]:
    responder_password = (os.getenv("RESPONDER_PASSWORD") or "demo-responder-2026").strip()
    return [
        {
            "username": "responder",
            "role": "responder",
            "display_name": "Test Responder",
            "secret": responder_password,
        },
        {
            "username": "john",
            "role": "responder",
            "display_name": "Test Responder John",
            "secret": "1234",
        },
        {
            "username": "ana",
            "role": "student",
            "display_name": "Grade 9 - Ana (demo)",
            "secret": "2580",
            "label": "Grade 9 - Ana (demo)",
            "student_id": "2026-00123",
            "trusted_contact": "09171234567",
            "campus_security": "09181234567",
            "barangay_desk": "(02) 8123-4567",
        },
        {
            "username": "ben",
            "role": "student",
            "display_name": "Grade 10 - Ben (demo)",
            "secret": "3691",
            "label": "Grade 10 - Ben (demo)",
            "student_id": "2026-00456",
            "trusted_contact": "09179876543",
            "campus_security": "09181234567",
            "barangay_desk": "(02) 8123-4567",
        },
    ]


def upsert_account(session, data: dict[str, object]) -> None:
    username = str(data["username"])
    account = session.query(db.Account).filter(db.Account.username == username).one_or_none()
    if account is None:
        account = db.Account(username=username, created_at=db.utcnow())
        session.add(account)
    account.role = str(data["role"])
    account.display_name = str(data["display_name"])
    account.secret_hash = auth.hash_secret(str(data["secret"]))
    account.label = data.get("label") if isinstance(data.get("label"), str) else None
    account.student_id = data.get("student_id") if isinstance(data.get("student_id"), str) else None
    account.trusted_contact = data.get("trusted_contact") if isinstance(data.get("trusted_contact"), str) else None
    account.campus_security = data.get("campus_security") if isinstance(data.get("campus_security"), str) else None
    account.barangay_desk = data.get("barangay_desk") if isinstance(data.get("barangay_desk"), str) else None
    account.active = True


def main() -> None:
    db.init_db()
    accounts = test_accounts()
    with db.SessionLocal() as session:
        for data in accounts:
            upsert_account(session, data)
        session.commit()
    print("Test accounts created or updated (non-emergency demo data):")
    for data in accounts:
        if data["role"] == "responder":
            print(f"  responder: {data['username']} / password {data['secret']}")
        else:
            print(f"  student:   {data['username']} / PIN {data['secret']}  ({data['display_name']})")
    print("Change or remove these accounts before any real use.")


if __name__ == "__main__":
    main()
