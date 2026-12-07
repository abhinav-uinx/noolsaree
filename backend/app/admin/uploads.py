"""Upload saree photos, model cut-outs, ornament images and reel videos to Supabase Storage.

Images are checked by decoding them (not by trusting the file name), resized,
stripped of metadata (EXIF/GPS) and re-saved as WebP with a random file name.
"""
from __future__ import annotations

import io
import re
import uuid
from datetime import date
from typing import Literal

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field
from PIL import Image, ImageOps, UnidentifiedImageError

from ..security import AdminDep
from ..supabase import sb

router = APIRouter(prefix="/api/admin/uploads", tags=["image uploads"])
Folder = Literal["sarees", "rack", "models", "ornaments", "collections", "bridal", "reels", "site"]
MAX_IMAGE = 12 * 1024 * 1024
MAX_VIDEO = 80 * 1024 * 1024
MAX_SIDE = 2400
Image.MAX_IMAGE_PIXELS = 60_000_000  # guard against decompression bombs


async def _read_limited(f: UploadFile, limit: int) -> bytes:
    buf = bytearray()
    while chunk := await f.read(1024 * 1024):
        buf += chunk
        if len(buf) > limit:
            raise HTTPException(413, f"File is too large (max {limit // (1024 * 1024)} MB).")
    return bytes(buf)


def _is_mp4(data: bytes) -> bool:
    return len(data) > 12 and data[4:8] == b"ftyp"


def _is_webm(data: bytes) -> bool:
    return data[:4] == b"\x1a\x45\xdf\xa3"


def _process_image(data: bytes) -> tuple[bytes, int, int]:
    try:
        with Image.open(io.BytesIO(data)) as probe:
            probe.verify()
        img = Image.open(io.BytesIO(data))
        if img.format not in {"JPEG", "PNG", "WEBP", "GIF", "MPO"}:
            raise HTTPException(415, "Use a JPG, PNG or WebP image.")
        img = ImageOps.exif_transpose(img)
        img.thumbnail((MAX_SIDE, MAX_SIDE))
        has_alpha = img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info)
        img = img.convert("RGBA" if has_alpha else "RGB")
        out = io.BytesIO()
        img.save(out, "WEBP", quality=86, method=5)   # new file: no EXIF / GPS data is copied
        return out.getvalue(), img.width, img.height
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(415, "That file is not a valid image.")


class VideoUploadIn(BaseModel):
    folder: Folder = "reels"
    type: Literal["video/mp4", "video/webm"]
    size: int = Field(gt=0, le=MAX_VIDEO)


@router.post("/video-url", status_code=201)
async def video_upload_url(body: VideoUploadIn, admin=AdminDep):
    """Videos are too big for serverless request limits, so the browser uploads them straight to
    Storage with a one-time signed link. The file name is random and the type is fixed by us."""
    ext = "mp4" if body.type == "video/mp4" else "webm"
    path = f"{body.folder}/{date.today().strftime('%Y/%m')}/{uuid.uuid4().hex}.{ext}"
    return {"upload_url": await sb.signed_upload_url(path), "url": sb.public_url(path), "path": path, "content_type": body.type}


@router.post("", status_code=201)
async def upload(file: UploadFile = File(...), folder: Folder = Form("sarees"), admin=AdminDep):
    ctype = (file.content_type or "").lower()
    stamp = date.today().strftime("%Y/%m")
    if ctype.startswith("video/"):
        data = await _read_limited(file, MAX_VIDEO)
        if _is_mp4(data):
            ext, ctype = "mp4", "video/mp4"
        elif _is_webm(data):
            ext, ctype = "webm", "video/webm"
        else:
            raise HTTPException(415, "Use an MP4 or WebM video.")
        path = f"{folder}/{stamp}/{uuid.uuid4().hex}.{ext}"
        url = await sb.upload(path, data, ctype)
        return {"url": url, "path": path, "type": "video", "bytes": len(data)}
    data = await _read_limited(file, MAX_IMAGE)
    webp, w, h = _process_image(data)
    path = f"{folder}/{stamp}/{uuid.uuid4().hex}.webp"
    url = await sb.upload(path, webp, "image/webp")
    return {"url": url, "path": path, "type": "image", "width": w, "height": h, "bytes": len(webp)}


@router.get("")
async def list_uploads(folder: Folder = "sarees", admin=AdminDep):
    """Lists the latest uploads in a folder (two levels: folder/YYYY/MM)."""
    out = []
    years = [e for e in await sb.list_files(f"{folder}/") if e.get("id") is None]
    for y in sorted((e["name"] for e in years), reverse=True)[:2]:
        months = [e for e in await sb.list_files(f"{folder}/{y}/") if e.get("id") is None]
        for m in sorted((e["name"] for e in months), reverse=True)[:6]:
            for f in await sb.list_files(f"{folder}/{y}/{m}/"):
                if f.get("id"):
                    p = f"{folder}/{y}/{m}/{f['name']}"
                    out.append({"path": p, "url": sb.public_url(p), "size": (f.get("metadata") or {}).get("size"),
                                "type": (f.get("metadata") or {}).get("mimetype"), "created_at": f.get("created_at")})
    return out[:300]


# Only files this server created can be deleted: folder/YYYY/MM/<32 hex>.<ext> — nothing else matches,
# so "..", absolute paths, encoded characters or other folders are impossible.
UPLOAD_PATH = re.compile(r"^(sarees|rack|models|ornaments|collections|bridal|reels|site)/20\d\d/(0[1-9]|1[0-2])/[a-f0-9]{32}\.(webp|mp4|webm)$")


@router.delete("")
async def delete_upload(path: str, admin=AdminDep):
    if not UPLOAD_PATH.fullmatch(path):
        raise HTTPException(422, "Invalid path.")
    await sb.remove([path])
    return {"ok": True}
