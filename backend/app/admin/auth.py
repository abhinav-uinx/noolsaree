"""Admin sign-in / sign-out. Customers sign in with Supabase Auth in the browser."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from datetime import datetime, timezone

from .. import login_guard
from ..passwords import PepperMissing, hash_password, verify_password
from ..security import CSRF_COOKIE, AdminDep, _claims, client_ip, end_session, ip_limiter, login_limiter, revoke_session, start_session
from ..config import settings
from ..supabase import sb

router = APIRouter(prefix="/api/auth/admin", tags=["admin auth"])


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    missing = settings.problems()
    if missing:   # names only, never values
        raise HTTPException(503, "Admin sign-in is not set up on this server yet: " + "; ".join(missing) + ".")
    email = body.email.strip().lower()
    ip = client_ip(request)
    ip_key, email_key = f"ip:{ip}", f"email:{email}"
    wait = await login_guard.retry_after(email, ip)          # shared across all server copies
    if wait is None:                                          # database unreachable → this server's memory
        wait = max(login_limiter.retry_after(email_key), ip_limiter.retry_after(ip_key))
    if wait:
        raise HTTPException(429, f"Too many attempts. Try again in {max(1, -(-wait // 60))} minute(s).", headers={"Retry-After": str(wait)})
    rows = await sb.select("admin", {"email": f"eq.{email}", "select": "uuid,name,email,password,pepper_id,session_version"})
    admin = rows[0] if rows else None
    try:
        ok, upgrade = verify_password(body.password, admin["password"] if admin else None, admin.get("pepper_id") if admin else None)
    except PepperMissing:
        raise HTTPException(503, "Admin sign-in is not set up on this server yet: ADMIN_PEPPER is missing.")
    if not ok:
        login_limiter.fail(email_key)
        ip_limiter.fail(ip_key)
        await login_guard.record(email, ip, False)
        raise HTTPException(401, "That email and password don't match an admin account.")
    login_limiter.reset(email_key)
    await login_guard.record(email, ip, True)
    changes = {"last_login_at": datetime.now(timezone.utc).isoformat()}
    if upgrade:   # transparently move old bcrypt / weaker hashes to Argon2id + pepper
        new_hash, pepper_id = hash_password(body.password)
        changes.update(password=new_hash, pepper_id=pepper_id)
    try:
        await sb.update("admin", {"uuid": f"eq.{admin['uuid']}"}, changes)
    except Exception:  # noqa: BLE001 — never block a correct sign-in over bookkeeping
        pass
    session = await start_session(request, response, admin)
    return {"admin": {"uuid": admin["uuid"], "name": admin["name"], "email": admin["email"]}, **session}


@router.post("/logout-everywhere")
async def logout_everywhere(response: Response, admin=AdminDep):
    """Ends every session of this admin on every device."""
    sv = int(admin.get("session_version") or 1) + 1
    await sb.update("admin", {"uuid": f"eq.{admin['uuid']}"}, {"session_version": sv})
    await sb.update("admin_sessions", {"admin_uuid": f"eq.{admin['uuid']}", "revoked_at": "is.null"},
                    {"revoked_at": datetime.now(timezone.utc).isoformat()})
    end_session(response)
    return {"ok": True}


@router.post("/logout")
async def logout(request: Request, response: Response):
    """Signing out ends the session on the server too — a copied cookie stops working at once."""
    try:
        claims = _claims(request)
        import uuid as _uuid
        await revoke_session(str(_uuid.UUID(hex=claims["jti"])), claims["sub"])
    except Exception:  # noqa: BLE001 — already signed out / expired: just clear the cookies
        pass
    end_session(response)
    return {"ok": True}


@router.get("/me")
async def me(request: Request, admin: dict = AdminDep):
    return {"admin": admin, "csrf": request.cookies.get(CSRF_COOKIE, "")}


@router.get("/sessions")
async def sessions(request: Request, admin: dict = AdminDep):
    """This admin's signed-in devices (no secrets: just device, when, and which one is this)."""
    rows = await sb.select("admin_sessions", {
        "admin_uuid": f"eq.{admin['uuid']}", "revoked_at": "is.null", "expires_at": f"gt.{datetime.now(timezone.utc).isoformat()}",
        "select": "id,device,created_at,last_seen_at,expires_at", "order": "last_seen_at.desc"})
    return [{**r, "current": r["id"] == request.state.session_id} for r in rows]


@router.delete("/sessions/{sid}")
async def end_one_session(sid: str, admin: dict = AdminDep):
    import uuid as _uuid
    try:
        sid = str(_uuid.UUID(sid))
    except ValueError:
        raise HTTPException(404, "Session not found.")
    await revoke_session(sid, admin["uuid"])
    return {"ok": True}
