"""Complaints customers raised (per item, within 2 days of delivery)."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from ..security import AdminDep
from ..supabase import sb
from .common import one

router = APIRouter(prefix="/api/admin/complaints", tags=["complaints"])


class ComplaintPatch(BaseModel):
    status: Literal["open", "in_review", "resolved", "rejected"]
    resolution: str = Field("", max_length=1000)


@router.get("")
async def list_complaints(status: str = "", admin=AdminDep):
    p = {"select": "*", "order": "created_at.desc"}
    if status:
        p["status"] = f"eq.{status}"
    return await sb.select("complaint_overview", p)


@router.patch("/{cid}")
async def update_complaint(cid: int, body: ComplaintPatch, admin=AdminDep):
    data = body.model_dump()
    data["resolved_at"] = datetime.now(timezone.utc).isoformat() if body.status in ("resolved", "rejected") else None
    return one(await sb.update("complaints", {"id": f"eq.{cid}"}, data), "Complaint")
