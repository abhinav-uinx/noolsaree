"""Settings loaded from backend/.env (never hard-code secrets)."""
from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


def _bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    supabase_url: str = field(default_factory=lambda: os.getenv("SUPABASE_URL", "").rstrip("/"))
    supabase_secret_key: str = field(default_factory=lambda: os.getenv("SUPABASE_SECRET_KEY", ""))
    session_secret: str = field(default_factory=lambda: os.getenv("SESSION_SECRET", ""))
    # secret mixed into every admin password before hashing; kept out of the database (min 32 chars)
    admin_pepper: str = field(default_factory=lambda: os.getenv("ADMIN_PEPPER", ""))
    session_hours: int = field(default_factory=lambda: int(os.getenv("SESSION_HOURS", "8")))
    # https-only cookies: on by default when hosted on Vercel (always https), off for http://localhost
    cookie_secure: bool = field(default_factory=lambda: _bool("COOKIE_SECURE", default=bool(os.getenv("VERCEL"))))
    allowed_origins: list[str] = field(default_factory=lambda: [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()])
    media_bucket: str = field(default_factory=lambda: os.getenv("MEDIA_BUCKET", "media"))
    frontend_dist: Path = field(default_factory=lambda: Path(os.getenv("FRONTEND_DIST", str(BACKEND_DIR.parent / "frontend" / "dist"))))
    # hosts this server answers for (Host header). Add your own domain here when you have one.
    allowed_hosts: list[str] = field(default_factory=lambda: [h.strip() for h in os.getenv(
        "ALLOWED_HOSTS", "localhost,127.0.0.1,noolsaree.vercel.app,*.vercel.app").split(",") if h.strip()])
    debug: bool = field(default_factory=lambda: _bool("DEBUG"))

    @property
    def on_vercel(self) -> bool:
        return bool(os.getenv("VERCEL"))

    def problems(self) -> list[str]:
        out = []
        if not self.supabase_url.startswith("https://"):
            out.append("SUPABASE_URL is missing or not https")
        if not self.supabase_secret_key:
            out.append("SUPABASE_SECRET_KEY is missing")
        elif self.supabase_secret_key.startswith("sb_publishable_"):
            out.append("SUPABASE_SECRET_KEY must be the secret key, not the publishable key")
        if len(self.session_secret) < 32:
            out.append("SESSION_SECRET must be at least 32 characters")
        if self.admin_pepper and len(self.admin_pepper) < 32:
            out.append("ADMIN_PEPPER must be at least 32 characters (or leave it out)")
        return out


settings = Settings()
