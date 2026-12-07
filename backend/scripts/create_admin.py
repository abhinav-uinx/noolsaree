"""Create an admin, or reset an admin's password.

    python scripts/create_admin.py manjudammam@gmail.com --name "Manju"

You are asked for the password (it is not shown while typing). Only an Argon2id hash
(salted, and peppered with ADMIN_PEPPER when set) is stored in the `admin` table —
the password itself is never saved. Resetting a password signs that admin out everywhere.
"""
from __future__ import annotations

import argparse
import asyncio
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.config import settings  # noqa: E402
from app.passwords import hash_password, is_breached, password_problem  # noqa: E402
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
        if (p := password_problem(pw, email)):
            print("  " + p)
            continue
        if await is_breached(pw):
            print("  This password appears in known data breaches. Please choose a different one.")
            continue
        if getpass.getpass("Repeat password: ") != pw:
            print("  The two passwords don't match.")
            continue
        break
    sb = Supabase()
    try:
        from datetime import datetime, timezone
        h, pepper_id = hash_password(pw)
        old = await sb.select("admin", {"email": f"eq.{email}", "select": "session_version"})
        row = {"email": email, "password": h, "pepper_id": pepper_id,
               "password_changed_at": datetime.now(timezone.utc).isoformat(),
               "session_version": (int(old[0].get("session_version") or 1) + 1) if old else 1}
        if a.name:
            row["name"] = a.name
        saved = (await sb.insert("admin", row, upsert_on="email"))[0]
    finally:
        await sb.close()
    how = "Argon2id + pepper" if pepper_id else "Argon2id (no ADMIN_PEPPER set — run scripts/add_pepper.py for extra protection)"
    print(f"Admin ready: {saved['email']}  (uuid {saved['uuid']}). Password stored as {how}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
