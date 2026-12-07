"""Small, dependency-free client for Supabase REST (PostgREST) and Storage.

Uses the SECRET key, so every call here bypasses row-level security.
Only admin routes that have already checked the admin session may use it.
"""
from __future__ import annotations

from typing import Any
from urllib.parse import quote

import httpx

from .config import settings


class SupabaseError(Exception):
    def __init__(self, status: int, message: str, code: str | None = None):
        super().__init__(message)
        self.status, self.message, self.code = status, message, code


def _headers(extra: dict[str, str] | None = None) -> dict[str, str]:
    key = settings.supabase_secret_key
    h = {"apikey": key}
    if key.startswith("eyJ"):  # legacy service_role JWT keys also need the bearer header
        h["Authorization"] = f"Bearer {key}"
    if extra:
        h.update(extra)
    return h


class Supabase:
    def __init__(self, client: httpx.AsyncClient | None = None):
        self._client = client

    @property
    def client(self) -> httpx.AsyncClient:
        if self._client is None:
            self._client = httpx.AsyncClient(timeout=httpx.Timeout(20.0, connect=10.0))
        return self._client

    async def close(self) -> None:
        if self._client is not None:
            await self._client.aclose()

    @staticmethod
    def _raise(r: httpx.Response) -> None:
        if r.status_code >= 400:
            try:
                body = r.json()
                msg = body.get("message") or body.get("error") or body.get("msg") or r.text
                code = body.get("code")
            except ValueError:
                msg, code = r.text, None
            raise SupabaseError(r.status_code, str(msg)[:500], code)

    # ---------- database (PostgREST) ----------
    async def select(self, table: str, params: dict[str, str] | None = None, *, count: bool = False) -> Any:
        h = _headers({"Prefer": "count=exact"} if count else None)
        r = await self.client.get(f"{settings.supabase_url}/rest/v1/{table}", params=params or {}, headers=h)
        self._raise(r)
        if count:
            total = r.headers.get("content-range", "*/0").split("/")[-1]
            return r.json(), int(total) if total.isdigit() else 0
        return r.json()

    async def insert(self, table: str, rows: dict | list, *, upsert_on: str | None = None) -> list[dict]:
        prefer = "return=representation"
        params = {}
        if upsert_on:
            prefer += ",resolution=merge-duplicates"
            params["on_conflict"] = upsert_on
        r = await self.client.post(f"{settings.supabase_url}/rest/v1/{table}", params=params, json=rows,
                                   headers=_headers({"Prefer": prefer, "Content-Type": "application/json"}))
        self._raise(r)
        return r.json()

    async def update(self, table: str, filters: dict[str, str], values: dict) -> list[dict]:
        if not filters:
            raise ValueError("refusing to update without a filter")
        r = await self.client.patch(f"{settings.supabase_url}/rest/v1/{table}", params=filters, json=values,
                                    headers=_headers({"Prefer": "return=representation", "Content-Type": "application/json"}))
        self._raise(r)
        return r.json()

    async def delete(self, table: str, filters: dict[str, str]) -> list[dict]:
        if not filters:
            raise ValueError("refusing to delete without a filter")
        r = await self.client.delete(f"{settings.supabase_url}/rest/v1/{table}", params=filters,
                                     headers=_headers({"Prefer": "return=representation"}))
        self._raise(r)
        return r.json()

    async def rpc(self, fn: str, args: dict | None = None) -> Any:
        r = await self.client.post(f"{settings.supabase_url}/rest/v1/rpc/{fn}", json=args or {},
                                   headers=_headers({"Content-Type": "application/json"}))
        self._raise(r)
        return r.json() if r.content else None

    # ---------- storage ----------
    def public_url(self, path: str) -> str:
        return f"{settings.supabase_url}/storage/v1/object/public/{settings.media_bucket}/{quote(path)}"

    async def upload(self, path: str, data: bytes, content_type: str) -> str:
        r = await self.client.post(f"{settings.supabase_url}/storage/v1/object/{settings.media_bucket}/{quote(path)}",
                                   content=data, headers=_headers({"Content-Type": content_type, "x-upsert": "false",
                                                                   "Cache-Control": "max-age=31536000"}))
        self._raise(r)
        return self.public_url(path)

    async def signed_upload_url(self, path: str) -> str:
        """A one-time URL the browser can PUT a file to directly (skips the API's request-size limit)."""
        r = await self.client.post(f"{settings.supabase_url}/storage/v1/object/upload/sign/{settings.media_bucket}/{quote(path)}",
                                   json={}, headers=_headers({"Content-Type": "application/json"}))
        self._raise(r)
        rel = r.json().get("url", "")
        if not rel.startswith("/object/upload/sign/"):
            raise SupabaseError(502, "Storage did not return an upload link.")
        return f"{settings.supabase_url}/storage/v1{rel}"

    async def list_files(self, prefix: str, limit: int = 200) -> list[dict]:
        r = await self.client.post(f"{settings.supabase_url}/storage/v1/object/list/{settings.media_bucket}",
                                   json={"prefix": prefix, "limit": limit, "sortBy": {"column": "created_at", "order": "desc"}},
                                   headers=_headers({"Content-Type": "application/json"}))
        self._raise(r)
        return r.json()

    async def remove(self, paths: list[str]) -> None:
        r = await self.client.request("DELETE", f"{settings.supabase_url}/storage/v1/object/{settings.media_bucket}",
                                      json={"prefixes": paths}, headers=_headers({"Content-Type": "application/json"}))
        self._raise(r)


sb = Supabase()
