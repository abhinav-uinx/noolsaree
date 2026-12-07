"""Helpers shared by admin routes."""
from __future__ import annotations

import re

from fastapi import HTTPException

SAFE_TEXT = re.compile(r"^[^\x00-\x08\x0b\x0c\x0e-\x1f]*$")
# Stored image/video addresses: either a file shipped with the site (assets/...) or a public file in OUR
# Supabase bucket. Each path segment must be a plain name — no "..", no empty segments, no encoded tricks.
_SEG = r"[A-Za-z0-9_][A-Za-z0-9_.-]*"


def _media_re():
    from ..config import settings
    host = re.escape(settings.supabase_url.rstrip("/").removeprefix("https://")) if settings.supabase_url else r"[a-z0-9-]+\.supabase\.co"
    bucket = re.escape(settings.media_bucket)
    return re.compile(rf"^(assets(?:/{_SEG})+|https://{host}/storage/v1/object/public/{bucket}(?:/{_SEG})+)?$")


def ilike(q: str) -> str:
    """Escape user text for a PostgREST ilike filter."""
    q = re.sub(r"[%_*,()\\]", " ", q).strip()
    return f"*{q}*"


def check_media(url: str | None, field: str) -> str:
    url = (url or "").strip()
    if len(url) > 500 or "/../" in url or url.endswith("/..") or not _media_re().match(url):
        raise HTTPException(422, f"{field}: use an uploaded image or a path under assets/.")
    return url


def one(rows: list, what: str = "Item") -> dict:
    if not rows:
        raise HTTPException(404, f"{what} not found.")
    return rows[0]
