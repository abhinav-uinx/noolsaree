"""NOOLSAREE backend: secure admin API + serves the built React site."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.trustedhost import TrustedHostMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from .admin import admins, auth, cancellations, collections, complaints, customers, dashboard, orders, products, site_settings, uploads
from . import ratelimit
from .config import settings
from .login_guard import ip_fingerprint
from .security import client_ip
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
       "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://api.pwnedpasswords.com; "
       "manifest-src 'self'; worker-src 'self' blob:; upgrade-insecure-requests")

UNSAFE = {"POST", "PUT", "PATCH", "DELETE"}
MAX_JSON = 256 * 1024                 # admin forms are small
MAX_MULTIPART = 13 * 1024 * 1024      # one image (browser shrinks big photos first)


def _deny(status: int, detail: str, headers: dict | None = None) -> JSONResponse:
    return JSONResponse({"detail": detail}, status_code=status, headers=headers)


def _same_origin(request: Request) -> bool:
    """Blocks cross-site requests (CSRF) even before the token check: the browser always tells us
    where a request comes from, and a page on another site can't fake these headers."""
    site = request.headers.get("sec-fetch-site")
    if site and site not in ("same-origin", "none"):
        return False
    origin = request.headers.get("origin")
    if origin:
        host = request.headers.get("host", "")
        allowed = {f"https://{host}", f"http://{host}", *settings.allowed_origins}
        return origin in allowed
    return True   # no Origin/Sec-Fetch headers: not a browser cross-site request (still needs the CSRF token)


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    if path.startswith("/api/"):
        method = request.method
        # 1) where the request comes from
        if method in UNSAFE and not _same_origin(request):
            return _deny(403, "Blocked: this request did not come from the NOOLSAREE site.")
        # 2) size & type — reject before reading anything
        if method in UNSAFE:
            ctype = (request.headers.get("content-type") or "").split(";")[0].strip().lower()
            length = request.headers.get("content-length")
            if length is None and method != "DELETE":
                return _deny(411, "Missing Content-Length.")
            if length is not None and (not length.isdigit()):
                return _deny(400, "Bad Content-Length.")
            n = int(length or 0)
            if ctype == "multipart/form-data":
                if n > MAX_MULTIPART:
                    return _deny(413, "File is too large.")
            elif n > 0 and ctype != "application/json":
                return _deny(415, "Send JSON.")
            elif n > MAX_JSON:
                return _deny(413, "Request too large.")
        # 3) rate limits (shared across all server copies)
        who = ip_fingerprint(client_ip(request))
        wait = await ratelimit.hit("auth" if path == "/api/auth/admin/login" else "api", who)
        if wait:
            return _deny(429, f"Too many requests. Please wait {max(1, -(-wait // 60))} minute(s).", {"Retry-After": str(wait)})

    resp = await call_next(request)

    # 4) per-admin limits & audit trail for changes (admin known only after authentication)
    admin = getattr(request.state, "admin", None)
    if admin and path.startswith("/api/admin/") and request.method in UNSAFE:
        try:
            await sb.insert("admin_audit_log", {"admin_uuid": admin["uuid"], "admin_email": admin["email"], "method": request.method,
                                                "path": path[:300], "status": resp.status_code, "ip_hash": ip_fingerprint(client_ip(request))})
        except Exception:  # noqa: BLE001 — auditing must not break the request
            log.warning("audit log write failed for %s %s", request.method, path)

    # 5) security headers on every response
    h = resp.headers
    h.setdefault("X-Content-Type-Options", "nosniff")
    h.setdefault("X-Frame-Options", "DENY")
    h.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    h.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()")
    h.setdefault("Cross-Origin-Opener-Policy", "same-origin")
    h.setdefault("Cross-Origin-Resource-Policy", "same-origin")
    h.setdefault("X-Permitted-Cross-Domain-Policies", "none")
    h.setdefault("Content-Security-Policy", CSP)
    if settings.cookie_secure:
        h.setdefault("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload")
    if path.startswith("/api/"):
        h["Cache-Control"] = "no-store"
    return resp


app.add_middleware(TrustedHostMiddleware, allowed_hosts=settings.allowed_hosts + ["testserver"])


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

    root = dist.resolve()

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        # Path traversal: no dot-segments, hidden files, backslashes or NUL; the resolved file must stay inside dist/
        parts = path.replace("\\", "/").split("/")
        safe = path and "\x00" not in path and "\\" not in path and not any(p.startswith(".") for p in parts if p)
        if safe:
            f = (root / path).resolve()
            if f.is_file() and f.is_relative_to(root):
                return FileResponse(f)
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})
