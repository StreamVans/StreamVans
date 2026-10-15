"""StreamVans — customer-facing service catalogue + discontinued-service rules.

The live website's pricing config (synced by website_sync) is still the source of
numbers, but the APP only sells three services (v3 brief, June 2026):

    removals     → "Home & Office Removals"            (pricing category: Removals)
    single_item  → "Single-Item Delivery"              (Logistics "One-Off Courier" packages)
    business     → "Business Deliveries & Parcel Rounds" (Logistics dedicated / long-distance / contract)

"Vehicle Rental" (cars + vans) and vehicle transportation are DISCONTINUED: hidden
from every menu/quote/booking form and blocked server-side (website included once it
shares this backend). Historical bookings are preserved and flagged for admin review.
"""
from typing import Any, Dict, List, Optional

import pricing

DISCONTINUED_CATEGORIES = {"Vehicle Rental", "Vehicle Transport", "Van Hire", "Driving School"}
DISCONTINUED_MESSAGE = "This service is no longer offered by StreamVans. Please choose removals, single-item delivery or business deliveries."

# Package → service mapping. Matched on package id prefix first, then on name keywords.
_SINGLE_ITEM_PREFIXES = ("log-courier",)
_SINGLE_ITEM_WORDS = ("courier", "single")

SERVICES: List[Dict[str, Any]] = [
    {"key": "removals", "name": "Home & Office Removals", "short": "Furniture and belongings",
     "description": "House, flat and office moves with insured movers. Goods in Transit cover up to £10,000 on every job.",
     "icon": "home", "category": "Removals", "instant": True,
     "collects": ["addresses", "stops", "datetime", "items", "loadSize", "access", "photos", "contact"]},
    {"key": "single_item", "name": "Single-Item Delivery", "short": "One bulky item, collected and delivered",
     "description": "Sofas, beds, appliances and marketplace pickups — one item, collected and delivered safely.",
     "icon": "cube", "category": "Logistics", "instant": True,
     "collects": ["addresses", "datetime", "items", "access", "photos", "contact"]},
    {"key": "business", "name": "Business Deliveries & Parcel Rounds", "short": "One-off jobs and parcel rounds",
     "description": "Dedicated driver + van days, long-distance and multi-drop logistics. Parcel rounds are quoted after a short enquiry.",
     "icon": "business", "category": "Logistics", "instant": True,
     "collects": ["addresses", "stops", "datetime", "items", "loadSize", "access", "contact"],
     "enquiry": {"label": "Parcel rounds (regular depot work)", "note": "Tell us your volumes and areas — we quote parcel rounds individually."}},
]


def is_discontinued_category(category: Optional[str]) -> bool:
    return (category or "").strip() in DISCONTINUED_CATEGORIES


def is_discontinued_package(pkg: Optional[Dict[str, Any]]) -> bool:
    return bool(pkg) and (pkg.get("type") == "rental" or is_discontinued_category(pkg.get("category")))


def service_for_package(category: str, pkg: Dict[str, Any]) -> Optional[str]:
    if category == "Removals":
        return "removals"
    if category == "Logistics":
        pid, name = str(pkg.get("id", "")), str(pkg.get("name", "")).lower()
        if pid.startswith(_SINGLE_ITEM_PREFIXES) or any(w in name for w in _SINGLE_ITEM_WORDS):
            return "single_item"
        return "business"
    return None


def _m(v: Any) -> str:
    """£ formatter: 1.2 → £1.20, 95 → £95."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return "£—"
    return f"£{f:.0f}" if f == int(f) else f"£{f:.2f}"


def price_label(pkg: Dict[str, Any]) -> Dict[str, Any]:
    """Human price for a package: {amount, unit, conditions}. All ex-VAT (website convention)."""
    t = pkg.get("type")
    if t == "hourly":
        mh = pkg.get("minHours") or 1
        return {"amount": pkg.get("hourly"), "unit": "per hour", "conditions": f"Minimum {mh} hour{'s' if mh != 1 else ''}"}
    if t == "perMile":
        cond = f"{_m(pkg.get('perMile'))}/mile" + (f" · +{_m(pkg.get('labour'))} labour" if pkg.get("labour") else "")
        if pkg.get("minCharge"):
            return {"amount": pkg.get("minCharge"), "unit": "minimum charge", "conditions": cond}
        return {"amount": pkg.get("perMile"), "unit": "per mile", "conditions": cond if pkg.get("labour") else "Distance-based"}
    if t == "perMileDrops":
        return {"amount": pkg.get("perMile"), "unit": "per mile", "conditions": f"+{_m(pkg.get('perDrop'))} per extra drop"}
    if t == "daily":
        return {"amount": pkg.get("daily"), "unit": "per day", "conditions": "Driver + van, up to 8 hours"}
    if t == "contract":
        return {"amount": pkg.get("monthly"), "unit": "per month", "conditions": "Minimum 3 months"}
    if t == "rental":
        rates = pkg.get("rates") or {}
        return {"amount": rates.get("Daily"), "unit": "per day", "conditions": "Discontinued"}
    return {"amount": None, "unit": "", "conditions": ""}


def active_config() -> Dict[str, Any]:
    """Pricing config with discontinued categories/packages/resources removed."""
    cfg = pricing.current_config()
    cats = [c for c in cfg["categories"] if not is_discontinued_category(c)]
    pkgs: Dict[str, List[Dict[str, Any]]] = {}
    for c in cats:
        pkgs[c] = [p for p in cfg["packages"].get(c, []) if p.get("type") != "rental"]
    resources = [r for r in cfg["resources"] if not is_discontinued_category(r.get("category"))]
    return {**cfg, "categories": cats, "packages": pkgs, "resources": resources}


def catalogue() -> List[Dict[str, Any]]:
    """The three customer services with their live packages + 'from' prices."""
    cfg = active_config()
    out = []
    for s in SERVICES:
        packages = []
        for p in cfg["packages"].get(s["category"], []):
            if service_for_package(s["category"], p) != s["key"]:
                continue
            packages.append({**p, "price": price_label(p)})
        # Headline "from" price: prefer whole-service prices (per hour / minimum charge / per day / per month)
        # over raw per-mile rates, which are meaningless without a distance.
        priced = [p for p in packages if p["price"].get("amount")]
        headline = [p for p in priced if p["price"]["unit"] != "per mile"] or priced
        cheapest = min(headline, key=lambda p: p["price"]["amount"]) if headline else None
        out.append({**s, "packages": packages,
                    "from": {"amount": cheapest["price"]["amount"] if cheapest else None,
                             "unit": cheapest["price"]["unit"] if cheapest else "",
                             "conditions": cheapest["price"]["conditions"] if cheapest else "",
                             "exVat": True}})
    return out


def validate_bookable(category: str, pkg: Optional[Dict[str, Any]]) -> Optional[str]:
    """Return an error message if the category/package can't be sold through the app."""
    if is_discontinued_category(category) or is_discontinued_package(pkg):
        return DISCONTINUED_MESSAGE
    return None
