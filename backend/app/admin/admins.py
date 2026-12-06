"""Admin accounts: uuid, name, email, bcrypt-hashed password, created_at."""
from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from ..security import AdminDep, hash_password, password_problem, verify_password
from ..supabase import sb
from .common import one

router = APIRouter(prefix="/api/admin/admins", tags=["admins"])
PUBLIC = "uuid,name,email,created_at"   # the password hash is never sent to the browser


class AdminIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(min_length=3, max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=1, max_length=200)


class AdminPatch(BaseModel):
    name: str | None = Field(None, min_length=1, max_length=80)
    password: str | None = Field(None, max_length=200)
    current_password: str | None = Field(None, max_length=200)


def _check(pw: str) -> None:
    if (p := password_problem(pw)):
        raise HTTPException(422, f"Password: {p}")


@router.get("")
async def list_admins(admin=AdminDep):
    return await sb.select("admin", {"select": PUBLIC, "order": "created_at.asc"})


@router.post("", status_code=201)
async def create_admin(body: AdminIn, admin=AdminDep):
    _check(body.password)
    email = body.email.strip().lower()
    if await sb.select("admin", {"email": f"eq.{email}", "select": "uuid"}):
        raise HTTPException(409, "That email is already an admin.")
    row = one(await sb.insert("admin", {"name": body.name.strip(), "email": email, "password": hash_password(body.password)}))
    return {k: row[k] for k in PUBLIC.split(",")}


@router.patch("/{uid}")
async def update_admin(uid: str, body: AdminPatch, admin=AdminDep):
    data = {}
    if body.name:
        data["name"] = body.name.strip()
    if body.password:
        _check(body.password)
        if uid == admin["uuid"]:   # changing your own password needs the current one
            me = one(await sb.select("admin", {"uuid": f"eq.{uid}", "select": "password"}))
            if not verify_password(body.current_password or "", me["password"]):
                raise HTTPException(403, "Your current password is not correct.")
        data["password"] = hash_password(body.password)
    if not data:
        raise HTTPException(422, "Nothing to change.")
    row = one(await sb.update("admin", {"uuid": f"eq.{uid}"}, data), "Admin")
    return {k: row[k] for k in PUBLIC.split(",")}


@router.delete("/{uid}")
async def delete_admin(uid: str, admin=AdminDep):
    if uid == admin["uuid"]:
        raise HTTPException(409, "You can't remove your own account.")
    if len(await sb.select("admin", {"select": "uuid"})) <= 1:
        raise HTTPException(409, "There must be at least one admin.")
    one(await sb.delete("admin", {"uuid": f"eq.{uid}"}), "Admin")
    return {"ok": True}
