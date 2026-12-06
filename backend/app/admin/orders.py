"""Orders: list, details, status / courier / tracking updates, item status, CSV export."""
from __future__ import annotations

import csv
import io
from datetime import date
from typing import Literal

from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from ..security import AdminDep
from ..supabase import sb
from .common import ilike, one

router = APIRouter(prefix="/api/admin/orders", tags=["orders"])
OrderStatus = Literal["placed", "confirmed", "shipped", "out_for_delivery", "delivered", "cancelled", "returned"]


class OrderPatch(BaseModel):
    status: OrderStatus | None = None
    payment_status: Literal["pending", "paid", "refunded"] | None = None
    courier: str | None = Field(None, max_length=80)
    tracking_number: str | None = Field(None, max_length=80)
    expected_delivery: date | None = None
    admin_note: str | None = Field(None, max_length=1000)


class ItemPatch(BaseModel):
    status: Literal["active", "cancelled", "returned", "replaced"]


def _filters(status: str, q: str) -> dict:
    p = {"select": "*", "order": "placed_at.desc"}
    if status:
        p["status"] = f"eq.{status}"
    if q.strip():
        t = ilike(q)
        p["or"] = f"(order_number.ilike.{t},customer_name.ilike.{t},customer_email.ilike.{t},ship_name.ilike.{t},ship_phone.ilike.{t},ship_city.ilike.{t},ship_pincode.ilike.{t})"
    return p


@router.get("")
async def list_orders(status: str = "", q: str = "", limit: int = 200, admin=AdminDep):
    p = _filters(status, q)
    p["limit"] = str(max(1, min(limit, 1000)))
    return await sb.select("order_overview", p)


@router.get("/export.csv")
async def export_csv(status: str = "", q: str = "", admin=AdminDep):
    rows = await sb.select("order_overview", _filters(status, q))
    cols = ["order_number", "placed_at", "status", "customer_name", "customer_email", "ship_name", "ship_phone", "ship_city",
            "ship_state", "ship_pincode", "item_count", "subtotal", "discount", "total", "payment_method", "payment_status",
            "expected_delivery", "delivered_at"]
    buf = io.StringIO()
    buf.write("﻿")
    w = csv.writer(buf)
    w.writerow(cols)
    for r in rows:
        # neutralise spreadsheet formulas in customer-entered text
        w.writerow([("'" + str(v)) if isinstance(v, str) and v[:1] in "=+-@" else ("" if v is None else v) for v in (r.get(c) for c in cols)])
    name = f"noolsaree-orders-{date.today().isoformat()}.csv"
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv", headers={"Content-Disposition": f'attachment; filename="{name}"'})


@router.get("/{oid}")
async def get_order(oid: int, admin=AdminDep):
    o = one(await sb.select("orders", {"id": f"eq.{oid}", "select": "*,ordered_items(*),customers(name,email,phone),complaints(*),cancellation_requests(*)"}), "Order")
    o["ordered_items"].sort(key=lambda i: i["id"])
    return o


@router.patch("/{oid}")
async def update_order(oid: int, body: OrderPatch, admin=AdminDep):
    data = body.model_dump(exclude_none=True, mode="json")
    if not data:
        return await get_order(oid, admin)
    one(await sb.update("orders", {"id": f"eq.{oid}"}, data), "Order")
    return await get_order(oid, admin)


@router.patch("/items/{item_id}")
async def update_item(item_id: int, body: ItemPatch, admin=AdminDep):
    await sb.rpc("admin_set_item_status", {"p_item": item_id, "p_status": body.status})
    return {"ok": True}
