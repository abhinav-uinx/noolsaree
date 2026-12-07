"""Request rate limits for the API.

Counts live in the database (`hit_rate_limit` RPC — one atomic upsert per request), so limits
hold across every serverless copy. If the database can't be reached, a per-server memory
counter takes over so the API is never left unprotected.
"""
from __future__ import annotations

import threading
import time
from collections import defaultdict

from .supabase import sb

# (limit, window seconds) per bucket
RULES: dict[str, tuple[int, int]] = {
    "api": (300, 300),          # any /api request, per visitor: 300 / 5 min
    "auth": (20, 300),          # sign-in endpoint, per visitor: 20 / 5 min (on top of the per-email lockout)
    "write": (120, 300),        # admin changes, per admin: 120 / 5 min
    "upload": (40, 600),        # uploads, per admin: 40 / 10 min
}

_mem: dict[str, list[float]] = defaultdict(list)
_lock = threading.Lock()


def _memory_hit(key: str, limit: int, window: int) -> int:
    now = time.monotonic()
    with _lock:
        hits = [t for t in _mem[key] if now - t < window]
        hits.append(now)
        _mem[key] = hits
        if len(hits) > limit:
            return int(window - (now - hits[0])) + 1
    return 0


async def hit(bucket: str, who: str) -> int:
    """Counts one request. Returns 0 if allowed, else seconds to wait."""
    limit, window = RULES[bucket]
    key = f"{bucket}:{who}"[:200]
    try:
        wait = await sb.rpc("hit_rate_limit", {"p_key": key, "p_limit": limit, "p_window_seconds": window})
        return int(wait or 0)
    except Exception:  # noqa: BLE001 — storage hiccup → still limit, per server
        return _memory_hit(key, limit, window)
