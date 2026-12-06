"""Password hashing, admin sessions, CSRF protection and login rate limiting."""
from __future__ import annotations

import hmac
import secrets
import threading
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request, Response, status

from .config import settings
from .supabase import sb

SESSION_COOKIE = "ns_admin"
CSRF_COOKIE = "ns_csrf"
CSRF_HEADER = "x-csrf-token"
BCRYPT_ROUNDS = 12
# Hash of a random string: verified against when the email does not exist, so a
# wrong email takes as long as a wrong password (no account enumeration by timing).
_DUMMY_HASH = bcrypt.hashpw(secrets.token_bytes(16), bcrypt.gensalt(BCRYPT_ROUNDS))


# ---------------- passwords ----------------
def hash_password(password: str) -> str:
    """bcrypt with a fresh random salt (the salt is stored inside the hash)."""
    if len(password.encode()) > 72:
        raise ValueError("Password is too long (max 72 bytes).")
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(BCRYPT_ROUNDS)).decode()


def verify_password(password: str, hashed: str | None) -> bool:
    pw = password.encode()[:72]
    if not hashed:
        bcrypt.checkpw(pw, _DUMMY_HASH)  # same work as a real check
        return False
    try:
        return bcrypt.checkpw(pw, hashed.encode())
    except ValueError:
        return False


def password_problem(password: str) -> str | None:
    if len(password) < 10:
        return "Use at least 10 characters."
    if len(password.encode()) > 72:
        return "Use at most 72 characters."
    kinds = sum([any(c.islower() for c in password), any(c.isupper() for c in password),
                 any(c.isdigit() for c in password), any(not c.isalnum() for c in password)])
    if kinds < 3:
        return "Mix at least three of: lowercase, uppercase, numbers, symbols."
    return None


# ---------------- sessions ----------------
def _now() -> datetime:
    return datetime.now(timezone.utc)


def start_session(response: Response, admin: dict) -> dict:
    csrf = secrets.token_urlsafe(32)
    exp = _now() + timedelta(hours=settings.session_hours)
    token = jwt.encode({"sub": admin["uuid"], "email": admin["email"], "csrf": csrf, "jti": uuid.uuid4().hex,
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
    rows = await sb.select("admin", {"uuid": f"eq.{claims['sub']}", "select": "uuid,name,email"})
    if not rows:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This admin account no longer exists.")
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


login_limiter = RateLimiter()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
