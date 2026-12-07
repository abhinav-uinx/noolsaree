"""Password hashing, admin sessions, CSRF protection and login rate limiting."""
from __future__ import annotations

import hmac
import secrets
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from fastapi import Depends, HTTPException, Request, Response, status

from .config import settings
from .supabase import sb

SESSION_COOKIE = "ns_admin"
CSRF_COOKIE = "ns_csrf"
CSRF_HEADER = "x-csrf-token"


# ---------------- passwords ----------------
# Argon2id + pepper — see app/passwords.py
from .passwords import hash_password, is_breached, password_problem, verify_password  # noqa: E402,F401


# ---------------- sessions ----------------
def _now() -> datetime:
    return datetime.now(timezone.utc)


def _require_secret() -> None:
    # Never sign or accept sessions with a missing/weak key: that would let anyone forge an admin session.
    if len(settings.session_secret) < 32:
        raise HTTPException(503, "Admin sign-in is not set up on this server yet (SESSION_SECRET is missing).")


def start_session(response: Response, admin: dict) -> dict:
    _require_secret()
    csrf = secrets.token_urlsafe(32)
    exp = _now() + timedelta(hours=settings.session_hours)
    token = jwt.encode({"sub": admin["uuid"], "email": admin["email"], "csrf": csrf, "jti": uuid.uuid4().hex,
                        "sv": int(admin.get("session_version") or 1),   # changes when the password changes
                        "iat": _now(), "exp": exp, "typ": "admin"}, settings.session_secret, algorithm="HS256")
    common = dict(max_age=settings.session_hours * 3600, secure=settings.cookie_secure, samesite="strict", path="/")
    response.set_cookie(SESSION_COOKIE, token, httponly=True, **common)
    response.set_cookie(CSRF_COOKIE, csrf, httponly=False, **common)   # read by the frontend, echoed in a header
    return {"csrf": csrf, "expires": exp.isoformat()}


def end_session(response: Response) -> None:
    for name in (SESSION_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, path="/", secure=settings.cookie_secure, samesite="strict")


async def current_admin(request: Request) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in as an admin.")
    try:
        _require_secret()
        claims = jwt.decode(token, settings.session_secret, algorithms=["HS256"], options={"require": ["exp", "sub", "csrf"]})
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your admin session has expired. Please sign in again.")
    if claims.get("typ") != "admin":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid session.")
    # CSRF: every state-changing request must echo the token that was bound into the session
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        sent = request.headers.get(CSRF_HEADER, "")
        if not sent or not hmac.compare_digest(sent, claims["csrf"]):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Security check failed. Refresh the page and try again.")
    # the account must still exist (removing an admin signs them out everywhere)
    rows = await sb.select("admin", {"uuid": f"eq.{claims['sub']}", "select": "uuid,name,email,session_version"})
    if not rows:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This admin account no longer exists.")
    # a password change (or "sign out everywhere") bumps session_version → older sessions stop working
    if int(rows[0].get("session_version") or 1) != int(claims.get("sv") or 1):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "You were signed out because the password was changed. Please sign in again.")
    return rows[0]


AdminDep = Depends(current_admin)


# ---------------- login rate limiting ----------------
class RateLimiter:
    """Allows `limit` failed attempts per key within `window` seconds (in memory, per process)."""

    def __init__(self, limit: int = 5, window: int = 15 * 60):
        self.limit, self.window = limit, window
        self._hits: dict[str, deque] = defaultdict(deque)
        self._lock = threading.Lock()

    def _trim(self, key: str, now: float) -> deque:
        q = self._hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        return q

    def retry_after(self, *keys: str) -> int:
        now = time.monotonic()
        with self._lock:
            waits = [int(self.window - (now - q[0])) + 1 for k in keys if len(q := self._trim(k, now)) >= self.limit]
        return max(waits, default=0)

    def fail(self, *keys: str) -> None:
        now = time.monotonic()
        with self._lock:
            for k in keys:
                self._trim(k, now).append(now)

    def reset(self, *keys: str) -> None:
        with self._lock:
            for k in keys:
                self._hits.pop(k, None)


login_limiter = RateLimiter()                      # per admin email: 5 wrong passwords / 15 min
ip_limiter = RateLimiter(limit=40, window=15 * 60)  # per address: generous, so shared networks (and the shop's own PC) don't lock the admin out


def client_ip(request: Request) -> str:
    # Behind Vercel's edge the socket address is the proxy; Vercel sets x-real-ip to the visitor's address
    # (and overwrites any value a visitor sends), so it is safe to trust there — and only there.
    if settings.on_vercel:
        ip = request.headers.get("x-real-ip") or (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        if ip:
            return ip
    return request.client.host if request.client else "unknown"
