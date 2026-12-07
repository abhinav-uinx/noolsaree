"""Creates backend/.env: generates SESSION_SECRET and asks for the Supabase secret key (hidden input)."""
import getpass
import secrets
from pathlib import Path

env = Path(__file__).resolve().parent.parent / ".env"
example = env.with_name(".env.example").read_text()
current = env.read_text() if env.exists() else ""

def has(key: str) -> bool:
    return any(line.startswith(key + "=") and line.split("=", 1)[1].strip() for line in current.splitlines())

text = current or example
if not has("ADMIN_PEPPER"):
    pep = f"ADMIN_PEPPER={secrets.token_urlsafe(48)}"
    lines = text.splitlines()
    text = "\n".join(pep if l.startswith("ADMIN_PEPPER=") else l for l in lines) + "\n" if any(l.startswith("ADMIN_PEPPER=") for l in lines) else text.rstrip("\n") + "\n" + pep + "\n"
    print("Generated a new ADMIN_PEPPER (copy it to Vercel too).")
if not has("SESSION_SECRET"):
    text = "\n".join(f"SESSION_SECRET={secrets.token_urlsafe(48)}" if l.startswith("SESSION_SECRET=") else l for l in text.splitlines()) + "\n"
    print("Generated a new SESSION_SECRET.")
if not has("SUPABASE_SECRET_KEY"):
    print("\nPaste the Supabase SECRET key (Supabase → Project Settings → API Keys → Secret keys, starts with sb_secret_).")
    print("It will not be shown while you paste.")
    key = getpass.getpass("Secret key: ").strip()
    if not key.startswith(("sb_secret_", "eyJ")):
        print("That doesn't look like a secret key — you can edit backend/.env later.")
    text = "\n".join(f"SUPABASE_SECRET_KEY={key}" if l.startswith("SUPABASE_SECRET_KEY=") else l for l in text.splitlines()) + "\n"
env.write_text(text)
print(f"\nSaved {env}. Keep this file private.")
