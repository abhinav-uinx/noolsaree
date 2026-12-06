"""Helpers shared by admin routes."""
from __future__ import annotations

import re

from fastapi import HTTPException

SAFE_TEXT = re.compile(r"^[^\x00-\x08\x0b\x0c\x0e-\x1f]*$")
MEDIA_PATH = re.compile(r"^(assets/[a-z0-9/_.-]+|https://[a-z0-9.-]+\.supabase\.co/storage/v1/object/public/[A-Za-z0-9/_.%-]+)?$")


def ilike(q: str) -> str:
    """Escape user text for a PostgREST ilike filter."""
    q = re.sub(r"[%_*,()\\]", " ", q).strip()
    return f"*{q}*"


def check_media(url: str | None, field: str) -> str:
    url = (url or "").strip()
    if not MEDIA_PATH.match(url):
        raise HTTPException(422, f"{field}: use an uploaded image or a path under assets/.")
    return url


def one(rows: list, what: str = "Item") -> dict:
    if not rows:
        raise HTTPException(404, f"{what} not found.")
    return rows[0]
