"""Numbers for the admin dashboard."""
from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter

from ..security import AdminDep
from ..supabase import sb

router = APIRouter(prefix="/api/admin/dashboard", tags=["dashboard"])


@router.get("")
async def dashboard(admin=AdminDep):
    orders = await sb.select("order_overview", {"select": "*", "order": "placed_at.desc"})
    complaints = await sb.select("complaints", {"select": "status"})
    cancels = await sb.select("cancellation_requests", {"select": "status"})
    _, customers = await sb.select("customers", {"select": "uuid", "limit": "1"}, count=True)
    _, products = await sb.select("products", {"select": "id", "limit": "1", "active": "eq.true"}, count=True)
    today = datetime.now(timezone.utc).date().isoformat()
    live = [o for o in orders if o["status"] not in ("cancelled", "returned")]
    by = lambda *s: sum(1 for o in orders if o["status"] in s)
    return {
        "orders": len(orders), "sales": sum(o["total"] for o in live), "orders_today": sum(1 for o in orders if o["placed_at"][:10] == today),
        "to_confirm": by("placed"), "to_ship": by("confirmed"), "on_the_way": by("shipped", "out_for_delivery"), "delivered": by("delivered"),
        "open_complaints": sum(1 for c in complaints if c["status"] in ("open", "in_review")),
        "pending_cancellations": sum(1 for c in cancels if c["status"] == "pending"),
        "customers": customers, "live_products": products, "latest": orders[:8],
    }
