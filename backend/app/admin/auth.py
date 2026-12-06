"""Admin sign-in / sign-out. Customers sign in with Supabase Auth in the browser."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ..security import AdminDep, client_ip, end_session, login_limiter, start_session, verify_password
from ..supabase import sb

router = APIRouter(prefix="/api/auth/admin", tags=["admin auth"])


class LoginIn(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=200)


@router.post("/login")
async def login(body: LoginIn, request: Request, response: Response):
    email = body.email.strip().lower()
    keys = (f"ip:{client_ip(request)}", f"email:{email}")
    wait = login_limiter.retry_after(*keys)
    if wait:
        raise HTTPException(429, f"Too many attempts. Try again in {max(1, wait // 60)} minute(s).", headers={"Retry-After": str(wait)})
    rows = await sb.select("admin", {"email": f"eq.{email}", "select": "uuid,name,email,password"})
    admin = rows[0] if rows else None
    if not verify_password(body.password, admin["password"] if admin else None):
        login_limiter.fail(*keys)
        raise HTTPException(401, "That email and password don't match an admin account.")
    login_limiter.reset(*keys)
    session = start_session(response, admin)
    return {"admin": {"uuid": admin["uuid"], "name": admin["name"], "email": admin["email"]}, **session}


@router.post("/logout")
async def logout(response: Response):
    end_session(response)
    return {"ok": True}


@router.get("/me")
async def me(request: Request, admin: dict = AdminDep):
    return {"admin": admin, "csrf": request.cookies.get("ns_csrf", "")}
