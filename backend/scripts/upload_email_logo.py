"""Uploads the Noolsaree logo images used in the branded emails to Supabase Storage.

    python scripts/upload_email_logo.py

They are stored in the public "media" bucket at site/email/, which is the address the
email templates in database/email-templates/ already point to.
"""
import sys
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from app.config import settings  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
FILES = ["noolsaree-logo-gold.png", "noolsaree-logo-maroon.png"]


def main() -> int:
    if not settings.supabase_secret_key or not settings.supabase_url:
        print("backend/.env is missing SUPABASE_URL or SUPABASE_SECRET_KEY. Run scripts/setup_env.py first.")
        return 1
    headers = {"apikey": settings.supabase_secret_key, "Content-Type": "image/png", "x-upsert": "true", "Cache-Control": "max-age=31536000"}
    if settings.supabase_secret_key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {settings.supabase_secret_key}"
    for name in FILES:
        data = (ROOT / "frontend" / "public" / "assets" / "email" / name).read_bytes()
        url = f"{settings.supabase_url}/storage/v1/object/{settings.media_bucket}/site/email/{name}"
        r = httpx.post(url, content=data, headers=headers, timeout=30)
        if r.status_code >= 400:
            print(f"Upload failed for {name}: {r.status_code} {r.text[:200]}")
            return 1
        print(f"Uploaded {name}\n  {settings.supabase_url}/storage/v1/object/public/{settings.media_bucket}/site/email/{name}")
    print("\nDone. The email templates can now show the logo.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
