"""Admin sign-in lockout that works on serverless hosts.

Every sign-in attempt is written to `admin_login_events` (email, a keyed hash of the visitor's
IP — never the raw address — success or failure, time). Counting recent failures in the
database means the limit holds across all server copies, which an in-memory counter can't do
on Vercel. Rules:
  * 5 wrong passwords for one admin email within 15 minutes → that email pauses for 15 minutes
  * 40 failures from one network within 15 minutes → that network pauses (stops broad guessing)
If the database can't be reached, a per-server memory counter is used instead (fails closed-ish).
"""
from __future__ import annotations

import hashlib
import hmac
from datetime import datetime, timedelta, timezone

from .config import settings
from .supabase import SupabaseError, sb


def parse_ts(v):   # late import avoids a cycle with security.py
    from .security import parse_ts as _p
    return _p(v)

WINDOW = timedelta(minutes=15)
EMAIL_LIMIT, IP_LIMIT = 5, 40
DAY, DAY_LIMIT, LONG_PAUSE = timedelta(hours=24), 15, timedelta(hours=1)   # repeated lockouts → 1-hour pause
KEEP = timedelta(days=90)


def ip_fingerprint(ip: str) -> str:
    return hmac.new(settings.session_secret.encode() or b"-", ip.encode(), hashlib.sha256).hexdigest()[:32]


def _iso(t: datetime) -> str:
    return t.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


async def _failures(column: str, value: str, since: datetime, limit: int) -> list[dict]:
    return await sb.select("admin_login_events", {
        column: f"eq.{value}", "ok": "is.false", "at": f"gte.{_iso(since)}",
        "select": "at", "order": "at.asc", "limit": str(limit)})


async def retry_after(email: str, ip: str) -> int | None:
    """Seconds to wait, 0 if allowed, or None if the database couldn't be asked."""
    now = datetime.now(timezone.utc)
    since = now - WINDOW
    try:
        by_email = await _failures("email", email, since, EMAIL_LIMIT)
        by_ip = await _failures("ip_hash", ip_fingerprint(ip), since, IP_LIMIT)
    except (SupabaseError, Exception):  # noqa: BLE001 — any storage problem → caller falls back
        return None
    waits = []
    for rows, limit in ((by_email, EMAIL_LIMIT), (by_ip, IP_LIMIT)):
        if len(rows) >= limit:
            first = parse_ts(rows[0]["at"])
            waits.append(int((first + WINDOW - now).total_seconds()) + 1)
    try:   # someone keeps coming back after each pause → make the pause much longer
        day = await sb.select("admin_login_events", {"email": f"eq.{email}", "ok": "is.false", "at": f"gte.{_iso(now - DAY)}",
                                                      "select": "at", "order": "at.desc", "limit": str(DAY_LIMIT)})
        if len(day) >= DAY_LIMIT:
            last = parse_ts(day[0]["at"])
            waits.append(int((last + LONG_PAUSE - now).total_seconds()) + 1)
    except Exception:  # noqa: BLE001
        pass
    return max([w for w in waits if w > 0], default=0)


async def record(email: str, ip: str, ok: bool) -> None:
    try:
        await sb.insert("admin_login_events", {"email": email[:254], "ip_hash": ip_fingerprint(ip), "ok": ok})
        if ok:   # tidy: old events aren't needed (one cheap delete on each successful sign-in)
            await sb.delete("admin_login_events", {"at": f"lt.{_iso(datetime.now(timezone.utc) - KEEP)}"})
    except Exception:  # noqa: BLE001 — logging attempts must never block a sign-in
        pass
