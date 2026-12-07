"""Customer accounts with order counts and spend (passwords are never readable).

Admins can add a customer (name, email, phone, password) and edit a customer's
name and phone. New accounts are created through Supabase Auth's admin API, so the
password is hashed by Supabase and never stored or shown here.
"""
from __future__ import annotations

import re

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..config import settings
from ..security import AdminDep
from ..supabase import _headers, sb

router = APIRouter(prefix="/api/admin/customers", tags=["customers"])
PHONE = re.compile(r"^[0-9+\- ]{0,20}$")
EMAIL = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[a-z]{2,}$", re.I)


def _clean_phone(v: str) -> str:
    v = (v or "").strip()
    if not PHONE.match(v):
        raise ValueError("Use digits only, e.g. 98765 43210.")
    return v


class CustomerIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: str = Field(max_length=254)
    phone: str = ""
    password: str = Field(min_length=8, max_length=72)

    @field_validator("email")
    @classmethod
    def check_email(cls, v):
        v = v.strip().lower()
        if not EMAIL.match(v):
            raise ValueError("Enter a valid email address.")
        return v

    _phone = field_validator("phone")(classmethod(lambda cls, v: _clean_phone(v)))

    @field_validator("name")
    @classmethod
    def strip_name(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("Enter the customer's name.")
        return v


class CustomerEdit(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    phone: str = ""

    _phone = field_validator("phone")(classmethod(lambda cls, v: _clean_phone(v)))


@router.get("")
async def list_customers(admin=AdminDep):
    customers = await sb.select("customers", {"select": "uuid,name,email,phone,created_at", "order": "created_at.desc"})
    orders = await sb.select("orders", {"select": "customer_uuid,total,status,placed_at"})
    stats: dict[str, dict] = {}
    for o in orders:
        s = stats.setdefault(o["customer_uuid"], {"orders": 0, "spent": 0, "last_order": None})
        s["orders"] += 1
        if o["status"] not in ("cancelled", "returned"):
            s["spent"] += o["total"]
        if not s["last_order"] or o["placed_at"] > s["last_order"]:
            s["last_order"] = o["placed_at"]
    return [{**c, **stats.get(c["uuid"], {"orders": 0, "spent": 0, "last_order": None})} for c in customers]


async def _auth_admin(method: str, path: str, json: dict) -> dict:
    r = await sb.client.request(method, f"{settings.supabase_url}/auth/v1/admin/{path}", json=json,
                                headers=_headers({"Content-Type": "application/json"}))
    if r.status_code >= 400:
        try:
            body = r.json()
            msg = body.get("msg") or body.get("message") or body.get("error_description") or body.get("error") or ""
        except ValueError:
            msg = ""
        if r.status_code == 422 and "already" in msg.lower():
            raise HTTPException(409, "A customer with this email already exists.")
        if "password" in msg.lower():
            raise HTTPException(422, msg)
        raise HTTPException(502, "Supabase could not create the account. Please try again.")
    return r.json()


@router.post("", status_code=201)
async def add_customer(body: CustomerIn, admin=AdminDep):
    email = body.email.lower()
    if await sb.select("customers", {"email": f"eq.{email}", "select": "uuid"}):
        raise HTTPException(409, "A customer with this email already exists.")
    user = await _auth_admin("POST", "users", {
        "email": email, "password": body.password, "email_confirm": True,   # added by staff: no confirmation email
        "user_metadata": {"full_name": body.name},
    })
    uid = user.get("id") or (user.get("user") or {}).get("id")
    if not uid:
        raise HTTPException(502, "Supabase could not create the account. Please try again.")
    # the database trigger creates the customers row; make sure name & phone are set
    row = await sb.update("customers", {"uuid": f"eq.{uid}"}, {"name": body.name, "phone": body.phone})
    if not row:
        row = await sb.insert("customers", {"uuid": uid, "name": body.name, "email": email, "phone": body.phone}, upsert_on="uuid")
    return row[0]


@router.patch("/{uid}")
async def edit_customer(uid: str, body: CustomerEdit, admin=AdminDep):
    if not re.fullmatch(r"[0-9a-f-]{36}", uid):
        raise HTTPException(404, "Customer not found.")
    rows = await sb.update("customers", {"uuid": f"eq.{uid}"}, {"name": body.name.strip(), "phone": body.phone})
    if not rows:
        raise HTTPException(404, "Customer not found.")
    try:   # keep the account's own name in step (best effort)
        await _auth_admin("PUT", f"users/{uid}", {"user_metadata": {"full_name": body.name.strip()}})
    except HTTPException:
        pass
    return rows[0]


@router.get("/{uid}")
async def customer_history(uid: str, admin=AdminDep):
    """One customer with every order, cancellation request and complaint."""
    if not re.fullmatch(r"[0-9a-f-]{36}", uid):
        raise HTTPException(404, "Customer not found.")
    rows = await sb.select("customers", {"uuid": f"eq.{uid}", "select": "uuid,name,email,phone,created_at"})
    if not rows:
        raise HTTPException(404, "Customer not found.")
    orders = await sb.select("orders", {
        "customer_uuid": f"eq.{uid}", "order": "placed_at.desc",
        "select": "id,order_number,status,payment_method,payment_status,total,placed_at,delivered_at,cancelled_at,expected_delivery,"
                  "ship_name,ship_phone,ship_line1,ship_line2,ship_city,ship_state,ship_pincode,ship_country,"
                  "ordered_items(id,name,size,qty,unit_price,status,image)",
    })
    cancels = await sb.select("cancellation_requests", {"customer_uuid": f"eq.{uid}", "select": "*", "order": "created_at.desc"})
    complaints = await sb.select("complaints", {"customer_uuid": f"eq.{uid}", "select": "*", "order": "created_at.desc"})
    numbers = {o["id"]: o["order_number"] for o in orders}
    items = {i["id"]: i["name"] for o in orders for i in o.get("ordered_items") or []}
    for r in cancels + complaints:
        r["order_number"] = numbers.get(r["order_id"], "")
        r["item_name"] = items.get(r.get("ordered_item_id")) if r.get("ordered_item_id") else None
    live = [o for o in orders if o["status"] not in ("cancelled", "returned")]
    return {
        **rows[0],
        "orders": orders, "cancellations": cancels, "complaints": complaints,
        "stats": {
            "orders": len(orders), "spent": sum(o["total"] for o in live),
            "delivered": sum(1 for o in orders if o["status"] == "delivered"),
            "cancelled": sum(1 for o in orders if o["status"] == "cancelled"),
            "avg_order": round(sum(o["total"] for o in live) / len(live)) if live else 0,
            "first_order": orders[-1]["placed_at"] if orders else None,
            "last_order": orders[0]["placed_at"] if orders else None,
        },
    }
