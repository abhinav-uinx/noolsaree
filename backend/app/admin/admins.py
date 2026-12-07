"""Admin accounts: uuid, name, email, Argon2id-hashed password (+ pepper), created_at."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

from ..passwords import PepperMissing, hash_password, is_breached, password_problem, verify_password
from ..security import AdminDep, start_session
from ..supabase import sb
from .common import one

router = APIRouter(prefix="/api/admin/admins", tags=["admins"])
PUBLIC = "uuid,name,email,created_at,last_login_at,password_changed_at"   # the password hash is never sent to the browser


class AdminIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=1, max_length=200)


class AdminPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=80)
    password: str | None = Field(None, max_length=200)
    current_password: str | None = Field(None, max_length=200)


async def _check(pw: str, email: str = "") -> None:
    if (p := password_problem(pw, email)):
        raise HTTPException(422, f"Password: {p}")
    if await is_breached(pw):
        raise HTTPException(422, "Password: this password has appeared in a known data breach. Please choose a different one.")


def _stored(pw: str) -> dict:
    h, pepper_id = hash_password(pw)
    return {"password": h, "pepper_id": pepper_id, "password_changed_at": datetime.now(timezone.utc).isoformat()}


@router.get("")
async def list_admins(admin=AdminDep):
    return await sb.select("admin", {"select": PUBLIC, "order": "created_at.asc"})


@router.post("", status_code=201)
async def create_admin(body: AdminIn, admin=AdminDep):
    email = body.email.strip().lower()
    await _check(body.password, email)
    if await sb.select("admin", {"email": f"eq.{email}", "select": "uuid"}):
        raise HTTPException(409, "That email is already an admin.")
    row = one(await sb.insert("admin", {"name": body.name.strip(), "email": email, **_stored(body.password)}))
    return {k: row.get(k) for k in PUBLIC.split(",")}


@router.patch("/{uid}")
async def update_admin(uid: str, body: AdminPatch, request: Request, response: Response, admin=AdminDep):
    data = {}
    if body.name:
        data["name"] = body.name.strip()
    if body.password:
        target = one(await sb.select("admin", {"uuid": f"eq.{uid}", "select": "email,password,pepper_id,session_version"}), "Admin")
        await _check(body.password, target["email"])
        if uid == admin["uuid"]:   # changing your own password needs the current one
            try:
                ok, _ = verify_password(body.current_password or "", target["password"], target.get("pepper_id"))
            except PepperMissing:
                raise HTTPException(503, "ADMIN_PEPPER is missing on this server.")
            if not ok:
                raise HTTPException(403, "Your current password is not correct.")
        data.update(_stored(body.password))
        data["session_version"] = int(target.get("session_version") or 1) + 1   # signs out all other sessions
    if not data:
        raise HTTPException(422, "Nothing to change.")
    row = one(await sb.update("admin", {"uuid": f"eq.{uid}"}, data), "Admin")
    if body.password and uid == admin["uuid"]:   # keep *this* browser signed in with a fresh session
        await start_session(request, response, row)
    return {k: row.get(k) for k in PUBLIC.split(",")}


@router.delete("/{uid}")
async def delete_admin(uid: str, admin=AdminDep):
    if uid == admin["uuid"]:
        raise HTTPException(409, "You can't remove your own account.")
    if len(await sb.select("admin", {"select": "uuid"})) <= 1:
        raise HTTPException(409, "There must be at least one admin.")
    one(await sb.delete("admin", {"uuid": f"eq.{uid}"}), "Admin")
    return {"ok": True}
