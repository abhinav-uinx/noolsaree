"""Sarees, blouses, ornaments and looks: create, edit, delete, prices, discounts, links."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..security import AdminDep
from ..supabase import sb
from .common import check_media, ilike, one

router = APIRouter(prefix="/api/admin/products", tags=["sarees"])
Kind = Literal["saree", "blouse", "half", "ornament", "look"]
Section = Literal["looks", "pick", "rack", "bridal"]


class ProductIn(BaseModel):
    sku: str = Field(min_length=2, max_length=60, pattern=r"^[a-z0-9][a-z0-9-]*$")
    name: str = Field(min_length=1, max_length=120)
    type_label: str = Field("", max_length=80)
    kind: Kind = "saree"
    price: int = Field(ge=0, le=10_000_000)
    discount_pct: int = Field(0, ge=0, le=90)
    image: str = ""
    image_back: str = ""
    model_image: str = ""
    tags: list[str] = Field(default_factory=list, max_length=20)
    sections: list[Section] = Field(default_factory=list)
    collection_id: int | None = None
    sort: int = Field(0, ge=-10000, le=10000)
    active: bool = True
    stock: int = Field(10, ge=0, le=100_000)
    meta: dict = Field(default_factory=dict)
    linked_ids: list[int] | None = Field(None, max_length=40)

    @field_validator("image", "image_back", "model_image")
    @classmethod
    def media(cls, v, info):
        return check_media(v, info.field_name)

    @field_validator("tags")
    @classmethod
    def clean_tags(cls, v):
        return sorted({t.strip().lower()[:30] for t in v if t.strip()})

    @field_validator("meta")
    @classmethod
    def small_meta(cls, v):
        if len(str(v)) > 4000:
            raise ValueError("Display details are too long.")
        return v


class PriceIn(BaseModel):
    id: int
    price: int = Field(ge=0, le=10_000_000)
    discount_pct: int = Field(ge=0, le=90)


class ActiveIn(BaseModel):
    active: bool


class StockIn(BaseModel):
    stock: int = Field(ge=0, le=100_000)


async def _links(pid: int, ids: list[int]) -> None:
    await sb.delete("product_links", {"product_id": f"eq.{pid}"})
    ids = [i for i in dict.fromkeys(ids) if i != pid]
    if ids:
        await sb.insert("product_links", [{"product_id": pid, "linked_id": lid, "sort": n} for n, lid in enumerate(ids)])


@router.get("")
async def list_products(q: str = "", kind: str = "", section: str = "", admin=AdminDep):
    params = {"select": "*,links:product_links!product_links_product_id_fkey(linked_id,sort)", "order": "sort.asc,id.asc"}
    if q.strip():
        params["or"] = f"(name.ilike.{ilike(q)},sku.ilike.{ilike(q)})"
    if kind:
        params["kind"] = f"eq.{kind}"
    if section:
        params["sections"] = f"cs.{{{section}}}"
    return await sb.select("products", params)


@router.get("/{pid}")
async def get_product(pid: int, admin=AdminDep):
    return one(await sb.select("products", {"id": f"eq.{pid}", "select": "*,links:product_links!product_links_product_id_fkey(linked_id,sort)"}), "Product")


@router.post("", status_code=201)
async def create_product(body: ProductIn, admin=AdminDep):
    data = body.model_dump(exclude={"linked_ids"})
    row = one(await sb.insert("products", data))
    if body.linked_ids is not None:
        await _links(row["id"], body.linked_ids)
    return row


@router.put("/{pid}")
async def update_product(pid: int, body: ProductIn, admin=AdminDep):
    data = body.model_dump(exclude={"linked_ids"})
    row = one(await sb.update("products", {"id": f"eq.{pid}"}, data), "Product")
    if body.linked_ids is not None:
        await _links(pid, body.linked_ids)
    return row


@router.patch("/{pid}/active")
async def set_active(pid: int, body: ActiveIn, admin=AdminDep):
    return one(await sb.update("products", {"id": f"eq.{pid}"}, {"active": body.active}), "Product")


@router.patch("/{pid}/stock")
async def set_stock(pid: int, body: StockIn, admin=AdminDep):
    """Manual stock count (e.g. after a physical stock-take or new arrivals)."""
    return one(await sb.update("products", {"id": f"eq.{pid}"}, {"stock": body.stock}), "Product")


@router.put("/{pid}/links")
async def set_links(pid: int, linked_ids: list[int] = Body(...), admin=AdminDep):
    one(await sb.select("products", {"id": f"eq.{pid}", "select": "id"}), "Product")
    await _links(pid, linked_ids[:40])
    return {"ok": True}


@router.patch("/prices/bulk")
async def bulk_prices(items: list[PriceIn] = Body(...), admin=AdminDep):
    if len(items) > 500:
        raise HTTPException(422, "Too many rows at once.")
    out = []
    for it in items:
        out += await sb.update("products", {"id": f"eq.{it.id}"}, {"price": it.price, "discount_pct": it.discount_pct})
    return {"updated": len(out)}


@router.delete("/{pid}")
async def delete_product(pid: int, admin=AdminDep):
    used = await sb.select("ordered_items", {"product_id": f"eq.{pid}", "select": "id", "limit": "1"})
    if used:
        raise HTTPException(409, "This product is in customer orders. Hide it (untick Live) instead of deleting, so order history stays intact.")
    one(await sb.delete("products", {"id": f"eq.{pid}"}), "Product")
    return {"ok": True}
