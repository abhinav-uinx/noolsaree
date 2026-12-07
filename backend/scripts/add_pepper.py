"""Adds a random ADMIN_PEPPER to backend/.env (once), and shows it so you can copy the same value
into Vercel → Settings → Environment Variables.

    python scripts/add_pepper.py

The pepper is a secret mixed into every admin password before hashing. It must be the SAME on
every server that uses this database (your computer and Vercel). If it is ever lost, reset the
admin password with scripts/create_admin.py.
"""
from __future__ import annotations

import secrets
from pathlib import Path

env = Path(__file__).resolve().parent.parent / ".env"
text = env.read_text(encoding="utf-8") if env.exists() else ""
existing = [l.split("=", 1)[1].strip() for l in text.splitlines() if l.startswith("ADMIN_PEPPER=")]
if existing and len(existing[0]) >= 32:
    value = existing[0]
    print("backend/.env already has an ADMIN_PEPPER — keeping it.")
else:
    value = secrets.token_urlsafe(48)
    env.write_text(text.rstrip("\n") + ("\n" if text else "") + f"ADMIN_PEPPER={value}\n", encoding="utf-8")
    print("Added ADMIN_PEPPER to backend/.env.")
print("\nCopy this exact value into Vercel → Settings → Environment Variables as ADMIN_PEPPER:\n")
print(f"  {value}\n")
print("Keep it secret. Then restart the local server and redeploy on Vercel.")
