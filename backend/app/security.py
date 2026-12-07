"""Password hashing, admin sessions, CSRF protection and login rate limiting."""
from __future__ import annotations

import hashlib
import re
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

# On https the cookies use the __Host- prefix: the browser then refuses them unless they are Secure,
# set by this exact host (no Domain=, so no subdomain can plant or read them) and Path=/.
SESSION_COOKIE = "__Host-ns_admin" if settings.cookie_secure else "ns_admin"
CSRF_COOKIE = "__Host-ns_csrf" if settings.cookie_secure else "ns_csrf"
CSRF_HEADER = "x-csrf-token"
IDLE_MINUTES = 30            # a session unused for this long ends (absolute limit: SESSION_HOURS)


# ---------------- passwords ----------------
# Argon2id + pepper — see app/passwords.py
from .passwords import hash_password, is_breached, password_problem, verify_password  # noqa: E402,F401


# ---------------- sessions ----------------
def _now() -> datetime:
    return datetime.now(timezone.utc)


def parse_ts(value: str) -> datetime:
    """Parses Postgres timestamps on any Python version (3.10 needs exactly 0/3/6 fraction digits)."""
    v = value.replace("Z", "+00:00").replace(" ", "T", 1)
    m = re.match(r"^(.*T\d\d:\d\d:\d\d)(\.\d+)?(.*)$", v)
    if m:
        frac = (m.group(2) or "")[1:7].ljust(6, "0") if m.group(2) else ""
        v = m.group(1) + (f".{frac}" if frac else "") + (m.group(3) or "")
    v = re.sub(r"([+-]\d\d)$", r"\1:00", v)          # "+00" → "+00:00"
    d = datetime.fromisoformat(v)
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def _require_secret() -> None:
    # Never sign or accept sessions with a missing/weak key: that would let anyone forge an admin session.
    if len(settings.session_secret) < 32:
        raise HTTPException(503, "Admin sign-in is not set up on this server yet (SESSION_SECRET is missing).")


def _fingerprint(value: str) -> str:
    return hmac.new(settings.session_secret.encode(), value.encode(), hashlib.sha256).hexdigest()[:32]


def _device(ua: str) -> str:
    """A short, human description of the browser for the "active sessions" list."""
    b = next((n for k, n in (("Edg/", "Edge"), ("OPR/", "Opera"), ("Chrome/", "Chrome"), ("Firefox/", "Firefox"), ("Safari/", "Safari")) if k in ua), "Browser")
    o = next((n for k, n in (("Android", "Android"), ("iPhone", "iPhone"), ("iPad", "iPad"), ("Windows", "Windows"), ("Mac OS", "Mac"), ("Linux", "Linux")) if k in ua), "")
    return f"{b} on {o}" if o else b


async def start_session(request: Request, response: Response, admin: dict) -> dict:
    _require_secret()
    sid, csrf = uuid.uuid4(), secrets.token_urlsafe(32)
    now = _now()
    exp = now + timedelta(hours=settings.session_hours)
    ua = request.headers.get("user-agent", "")
    from .login_guard import ip_fingerprint
    await sb.insert("admin_sessions", {"id": str(sid), "admin_uuid": admin["uuid"], "ua_hash": _fingerprint("ua:" + ua),
                                       "ip_hash": ip_fingerprint(client_ip(request)), "device": _device(ua)[:120],
                                       "expires_at": exp.isoformat()})
    token = jwt.encode({"sub": admin["uuid"], "email": admin["email"], "csrf": csrf, "jti": sid.hex,
                        "sv": int(admin.get("session_version") or 1),   # changes when the password changes
                        "iat": now, "exp": exp, "typ": "admin"}, settings.session_secret, algorithm="HS256")
    common = dict(max_age=settings.session_hours * 3600, secure=settings.cookie_secure, samesite="strict", path="/")
    response.set_cookie(SESSION_COOKIE, token, httponly=True, **common)
    response.set_cookie(CSRF_COOKIE, csrf, httponly=False, **common)   # read by the frontend, echoed in a header
    return {"csrf": csrf, "expires": exp.isoformat()}


def end_session(response: Response) -> None:
    for name in (SESSION_COOKIE, CSRF_COOKIE):
        response.delete_cookie(name, path="/", secure=settings.cookie_secure, samesite="strict")


async def revoke_session(sid: str, admin_uuid: str | None = None) -> None:
    f = {"id": f"eq.{sid}", "revoked_at": "is.null"}
    if admin_uuid:
        f["admin_uuid"] = f"eq.{admin_uuid}"
    await sb.update("admin_sessions", f, {"revoked_at": _now().isoformat()})


def _claims(request: Request) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in as an admin.")
    try:
        _require_secret()
        claims = jwt.decode(token, settings.session_secret, algorithms=["HS256"],
                            options={"require": ["exp", "sub", "csrf", "jti", "iat"]})
    except jwt.PyJWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your admin session has expired. Please sign in again.")
    if claims.get("typ") != "admin":
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid session.")
    return claims


async def current_admin(request: Request) -> dict:
    claims = _claims(request)
    # CSRF: every state-changing request must echo the token that was bound into the session
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        sent = request.headers.get(CSRF_HEADER, "")
        if not sent or not hmac.compare_digest(sent, claims["csrf"]):
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Security check failed. Refresh the page and try again.")
    sid = str(uuid.UUID(hex=claims["jti"]))
    rows = await sb.select("admin_sessions", {"id": f"eq.{sid}", "select": "id,admin_uuid,ua_hash,last_seen_at,expires_at,revoked_at"})
    s = rows[0] if rows else None
    now = _now()
    if not s or s["revoked_at"] or s["admin_uuid"] != claims["sub"]:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This session was signed out. Please sign in again.")
    if parse_ts(s["expires_at"]) <= now:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your admin session has expired. Please sign in again.")
    last = parse_ts(s["last_seen_at"])
    if now - last > timedelta(minutes=IDLE_MINUTES):
        await revoke_session(sid)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Signed out after {IDLE_MINUTES} minutes without activity. Please sign in again.")
    # Cookie theft: a session only works in the browser it was created in
    if not hmac.compare_digest(s["ua_hash"], _fingerprint("ua:" + request.headers.get("user-agent", ""))):
        await revoke_session(sid)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This session was opened in a different browser, so it was ended for safety. Please sign in again.")
    # the account must still exist (removing an admin signs them out everywhere)
    admins = await sb.select("admin", {"uuid": f"eq.{claims['sub']}", "select": "uuid,name,email,session_version"})
    if not admins:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "This admin account no longer exists.")
    # a password change (or "sign out everywhere") bumps session_version → older sessions stop working
    if int(admins[0].get("session_version") or 1) != int(claims.get("sv") or 1):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "You were signed out because the password was changed. Please sign in again.")
    if now - last > timedelta(seconds=60):   # keep "last seen" fresh without a write on every click
        await sb.update("admin_sessions", {"id": f"eq.{sid}"}, {"last_seen_at": now.isoformat()})
    request.state.admin = admins[0]
    request.state.session_id = sid
    # per-admin limits on changes and uploads (even a signed-in or hijacked session can't flood the shop)
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        from . import ratelimit
        bucket = "upload" if request.url.path.startswith("/api/admin/uploads") else "write"
        wait = await ratelimit.hit(bucket, claims["sub"])
        if wait:
            raise HTTPException(429, f"Too many changes in a short time. Please wait {max(1, -(-wait // 60))} minute(s).", headers={"Retry-After": str(wait)})
    return admins[0]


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
