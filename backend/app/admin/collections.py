"""Collections = the "Six Moods" arches on the home page."""
from __future__ import annotations

from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel, Field, field_validator

from ..security import AdminDep
from ..supabase import sb
from .common import check_media, one

router = APIRouter(prefix="/api/admin/collections", tags=["collections"])


class CollectionIn(BaseModel):
    slug: str = Field(min_length=2, max_length=60, pattern=r"^[a-z0-9][a-z0-9-]*$")
    name: str = Field(min_length=1, max_length=80)
    note: str = Field("", max_length=160)
    image: str = ""
    sort: int = Field(0, ge=-1000, le=1000)
    visible: bool = True
    product_ids: list[int] | None = Field(None, max_length=500)   # when sent, replaces the collection's products

    @field_validator("image")
    @classmethod
    def media(cls, v):
        return check_media(v, "image")


@router.get("")
async def list_collections(admin=AdminDep):
    return await sb.select("collections", {"select": "*", "order": "sort.asc"})


async def _set_products(cid: int, product_ids: list[int]) -> None:
    ids = sorted({int(i) for i in product_ids})
    await sb.update("products", {"collection_id": f"eq.{cid}"}, {"collection_id": None})   # clear the old list
    if ids:
        await sb.update("products", {"id": f"in.({','.join(map(str, ids))})"}, {"collection_id": cid})


@router.post("", status_code=201)
async def create(body: CollectionIn, admin=AdminDep):
    # the code (slug) is unique, so saving twice can never make a duplicate
    if await sb.select("collections", {"slug": f"eq.{body.slug}", "select": "id"}):
        raise HTTPException(409, "A collection with this code already exists — change the code.")
    row = one(await sb.insert("collections", body.model_dump(exclude={"product_ids"})))
    if body.product_ids is not None:
        await _set_products(row["id"], body.product_ids)
    return row


@router.put("/{cid}")
async def update(cid: int, body: CollectionIn, admin=AdminDep):
    clash = await sb.select("collections", {"slug": f"eq.{body.slug}", "id": f"neq.{cid}", "select": "id"})
    if clash:
        raise HTTPException(409, "Another collection already uses this code — change the code.")
    row = one(await sb.update("collections", {"id": f"eq.{cid}"}, body.model_dump(exclude={"product_ids"})), "Collection")
    if body.product_ids is not None:
        await _set_products(cid, body.product_ids)
    return row


@router.delete("/{cid}")
async def delete(cid: int, admin=AdminDep):
    one(await sb.delete("collections", {"id": f"eq.{cid}"}), "Collection")
    return {"ok": True}


@router.get("/{cid}/products")
async def collection_products(cid: int, admin=AdminDep):
    rows = await sb.select("products", {"collection_id": f"eq.{cid}", "select": "id"})
    return [r["id"] for r in rows]


@router.put("/{cid}/products")
async def set_collection_products(cid: int, product_ids: list[int] = Body(...), admin=AdminDep):
    """Choose which of the added products belong to this collection."""
    one(await sb.select("collections", {"id": f"eq.{cid}", "select": "id"}), "Collection")
    if len(product_ids) > 500:
        raise HTTPException(422, "Too many products.")
    await _set_products(cid, product_ids)
    return {"collection_id": cid, "products": len(set(product_ids))}
