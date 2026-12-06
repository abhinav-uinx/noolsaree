"""Cancellation requests (allowed until an order ships)."""
from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..security import AdminDep
from ..supabase import sb

router = APIRouter(prefix="/api/admin/cancellations", tags=["cancellations"])


class Decision(BaseModel):
    approve: bool
    note: str = Field("", max_length=500)


@router.get("")
async def list_requests(status: str = "", admin=AdminDep):
    p = {"select": "*", "order": "created_at.desc"}
    if status:
        p["status"] = f"eq.{status}"
    return await sb.select("cancellation_overview", p)


@router.post("/{rid}/decide")
async def decide(rid: int, body: Decision, admin=AdminDep):
    await sb.rpc("decide_cancellation", {"p_id": rid, "p_approve": body.approve, "p_note": body.note})
    return {"ok": True}
