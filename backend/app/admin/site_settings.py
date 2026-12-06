"""Homepage text, ticker, section visibility, site-wide sale, reel videos and contact details."""
from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Body, HTTPException
from pydantic import BaseModel, Field, ValidationError, field_validator

from ..security import AdminDep
from ..supabase import sb
from .common import check_media

router = APIRouter(prefix="/api/admin/settings", tags=["homepage & settings"])


class Hero(BaseModel):
    eyebrow: str = Field("", max_length=120)
    title: str = Field("", max_length=120)
    subtitle: str = Field("", max_length=400)


class Sale(BaseModel):
    pct: int = Field(0, ge=0, le=90)
    label: str = Field("", max_length=120)


class Sections(BaseModel):
    moods: bool = True
    looks: bool = True
    pick: bool = True
    rack: bool = True
    film: bool = True
    reels: bool = True
    bridal: bool = True


class Reel(BaseModel):
    title: str = Field("", max_length=80)
    place: str = Field("", max_length=80)
    fabric: str = Field("", max_length=60)
    video: str
    poster: str = ""
    secs: int | None = Field(None, ge=1, le=600)

    @field_validator("video", "poster")
    @classmethod
    def media(cls, v, info):
        return check_media(v, info.field_name)


class Contact(BaseModel):
    whatsapp: str = Field("", pattern=r"^(\d{11,15})?$")
    email: str = Field("", max_length=120)
    hours: str = Field("", max_length=120)
    # printed on invoices
    business_name: str = Field("", max_length=80)
    address: str = Field("", max_length=300)
    phone: str = Field("", max_length=20, pattern=r"^[0-9+\- ]*$")
    gstin: str = Field("", pattern=r"^([0-9A-Z]{15})?$")


SCHEMAS = {"hero": Hero, "sale": Sale, "sections": Sections, "contact": Contact}


@router.get("")
async def all_settings(admin=AdminDep):
    rows = await sb.select("site_settings", {"select": "key,value,updated_at"})
    return {r["key"]: r["value"] for r in rows}


@router.put("/{key}")
async def save(key: str, value: Any = Body(...), admin=AdminDep):
    try:
        if key == "ticker":
            if not isinstance(value, list) or len(value) > 20:
                raise HTTPException(422, "Ticker must be a list of up to 20 words.")
            clean = [str(w).strip()[:30] for w in value if str(w).strip()]
        elif key == "reels":
            if not isinstance(value, list) or len(value) > 12:
                raise HTTPException(422, "Up to 12 videos.")
            clean = [Reel(**r).model_dump(exclude_none=True) for r in value]
        elif key in SCHEMAS:
            if not isinstance(value, dict):
                raise HTTPException(422, "Expected an object.")
            clean = SCHEMAS[key](**value).model_dump()
        else:
            raise HTTPException(404, "Unknown setting.")
    except ValidationError as e:
        raise HTTPException(422, e.errors()[0].get("msg", "Invalid value."))
    await sb.insert("site_settings", {"key": key, "value": clean}, upsert_on="key")
    return {"key": key, "value": clean}
