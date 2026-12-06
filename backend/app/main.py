"""NOOLSAREE backend: secure admin API + serves the built React site."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .admin import admins, auth, cancellations, collections, complaints, customers, dashboard, orders, products, site_settings, uploads
from .config import settings
from .supabase import SupabaseError, sb

log = logging.getLogger("noolsaree")


@asynccontextmanager
async def lifespan(app: FastAPI):
    for p in settings.problems():
        log.warning("CONFIG: %s (see backend/.env.example)", p)
    yield
    await sb.close()


app = FastAPI(title="NOOLSAREE API", lifespan=lifespan,
              docs_url="/api/docs" if settings.debug else None, redoc_url=None,
              openapi_url="/api/openapi.json" if settings.debug else None)

if settings.allowed_origins:
    app.add_middleware(CORSMiddleware, allow_origins=settings.allowed_origins, allow_credentials=True,
                       allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type", "X-CSRF-Token"])

CSP = ("default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; "
       "script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; "
       "img-src 'self' data: blob: https://*.supabase.co; media-src 'self' blob: https://*.supabase.co; "
       "connect-src 'self' https://*.supabase.co wss://*.supabase.co")


@app.middleware("http")
async def security_headers(request: Request, call_next):
    if request.url.path.startswith("/api/") and request.headers.get("content-length", "0").isdigit() \
            and int(request.headers.get("content-length", "0")) > 90 * 1024 * 1024:
        return JSONResponse({"detail": "Request too large."}, status_code=413)
    resp = await call_next(request)
    resp.headers.setdefault("X-Content-Type-Options", "nosniff")
    resp.headers.setdefault("X-Frame-Options", "DENY")
    resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    resp.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
    resp.headers.setdefault("Content-Security-Policy", CSP)
    if settings.cookie_secure:
        resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    if request.url.path.startswith("/api/"):
        resp.headers["Cache-Control"] = "no-store"
    return resp


@app.exception_handler(SupabaseError)
async def supabase_error(request: Request, exc: SupabaseError):
    if exc.code == "23505":
        return JSONResponse({"detail": "That code or email is already used."}, status_code=409)
    if exc.status in (400, 404, 409, 422) or (exc.code or "").startswith("P0"):
        return JSONResponse({"detail": exc.message}, status_code=400)
    log.error("Supabase error %s %s", exc.status, exc.message)
    return JSONResponse({"detail": "The database is not reachable right now. Please try again."}, status_code=502)


@app.get("/api/health")
async def health():
    return {"ok": True, "configured": not settings.problems()}


for r in (auth, dashboard, products, uploads, collections, orders, complaints, cancellations, customers, site_settings, admins):
    app.include_router(r.router)


@app.api_route("/api/{rest:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def api_not_found(rest: str):
    raise HTTPException(404, "Not found.")


# ---------- the React site (frontend/dist) ----------
dist = settings.frontend_dist
if (dist / "index.html").exists():
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        f = (dist / path).resolve()
        if path and f.is_file() and dist.resolve() in f.parents:
            return FileResponse(f)
        return FileResponse(dist / "index.html", headers={"Cache-Control": "no-cache"})
