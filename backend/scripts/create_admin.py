"""Create an admin, or reset an admin's password.

    python scripts/create_admin.py manjudammam@gmail.com --name "Manju"

You are asked for the password (it is not shown while typing). Only a salted
bcrypt hash is stored in the `admin` table — the password itself is never saved.
"""
from __future__ import annotations

import argparse
import asyncio
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402
from app.security import hash_password, password_problem  # noqa: E402
from app.supabase import Supabase  # noqa: E402


async def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("email")
    ap.add_argument("--name", default="")
    a = ap.parse_args()
    problems = [p for p in settings.problems() if "SESSION_SECRET" not in p]
    if problems:
        print("Fix backend/.env first:\n  - " + "\n  - ".join(problems))
        return 1
    email = a.email.strip().lower()
    while True:
        pw = getpass.getpass("New admin password: ")
        if (p := password_problem(pw)):
            print("  " + p)
            continue
        if getpass.getpass("Repeat password: ") != pw:
            print("  The two passwords don't match.")
            continue
        break
    sb = Supabase()
    try:
        row = {"email": email, "password": hash_password(pw)}
        if a.name:
            row["name"] = a.name
        saved = (await sb.insert("admin", row, upsert_on="email"))[0]
    finally:
        await sb.close()
    print(f"Admin ready: {saved['email']}  (uuid {saved['uuid']}). Password stored as a bcrypt hash.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
