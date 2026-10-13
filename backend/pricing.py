"""StreamVans Ltd - server-side pricing engine & resource definitions.
Source of truth for all prices (mirrors the frontend price list). VAT 20%.
All prices EXCLUSIVE of VAT.
"""

from typing import Any, Dict, List, Optional

Pkg = Dict[str, Any]
Fields = Dict[str, Any]
LineItems = List[Dict[str, Any]]

VAT_RATE = 0.20

TIME_SLOTS = [
    "Morning 08:00\u201312:00",
    "Afternoon 12:00\u201317:00",
    "Evening 17:00\u201321:00",
    "Full Day 08:00\u201318:00",
]

RESOURCES = [
    {"id": "rent-transit", "category": "Vehicle Rental", "label": "Rental \u2022 Transit Van"},
    {"id": "rent-luton", "category": "Vehicle Rental", "label": "Rental \u2022 Luton Van"},
    {"id": "rent-manual", "category": "Vehicle Rental", "label": "Rental \u2022 Manual Car"},
    {"id": "rent-auto", "category": "Vehicle Rental", "label": "Rental \u2022 Automatic Car"},
    {"id": "rem-transit", "category": "Removals", "label": "Removals \u2022 Transit Van"},
    {"id": "rem-luton", "category": "Removals", "label": "Removals \u2022 Luton Van"},
    {"id": "log-transit", "category": "Logistics", "label": "Logistics \u2022 Transit Van"},
    {"id": "log-luton", "category": "Logistics", "label": "Logistics \u2022 Luton Van"},
]

CATEGORIES = ["Vehicle Rental", "Logistics", "Removals"]

# ---- Internal fleet capacity (admin-only; NEVER exposed to customers) ----
# Number of units bookable per resource per time-slot.
DEFAULT_CAPACITY = 1
RESOURCE_CAPACITY = {r["id"]: DEFAULT_CAPACITY for r in RESOURCES}


def resource_capacity(resource_id: str) -> int:
    return RESOURCE_CAPACITY.get(resource_id, DEFAULT_CAPACITY)

PACKAGES = {
    "Vehicle Rental": [
        {"id": "car-manual", "name": "Small/Medium Car (Manual)", "resource": "rent-manual", "type": "rental",
         "rates": {"Daily": 40, "Weekly": 128, "Monthly": 398}},
        {"id": "car-auto", "name": "Small/Medium Car (Automatic)", "resource": "rent-auto", "type": "rental",
         "rates": {"Daily": 50, "Weekly": 158, "Monthly": 498}},
        {"id": "rent-transit", "name": "Transit Van", "resource": "rent-transit", "type": "rental",
         "rates": {"Daily": 74, "Weekly": 213, "Monthly": 698}},
        {"id": "rent-luton", "name": "Luton Van (with Tail Lift)", "resource": "rent-luton", "type": "rental",
         "rates": {"Daily": 101, "Weekly": 288, "Monthly": 925}},
    ],
    "Removals": [
        {"id": "rem-1man", "name": "1 Man + Transit Van", "resource": "rem-transit", "type": "hourly", "hourly": 35, "minHours": 1},
        {"id": "rem-2man", "name": "2 Men + Large Van", "resource": "rem-transit", "type": "hourly", "hourly": 60, "minHours": 2},
        {"id": "rem-3man", "name": "3 Men + Luton Van (Tail Lift)", "resource": "rem-luton", "type": "hourly", "hourly": 75, "minHours": 3},
        {"id": "rem-ld-transit", "name": "Long Distance \u2014 Transit", "resource": "rem-transit", "type": "perMile", "perMile": 1.45, "minCharge": 180, "labour": 100},
        {"id": "rem-ld-luton", "name": "Long Distance \u2014 Luton", "resource": "rem-luton", "type": "perMile", "perMile": 1.70, "minCharge": 250, "labour": 100},
    ],
    "Logistics": [
        {"id": "log-courier-transit", "name": "One-Off Courier \u2014 Transit", "resource": "log-transit", "type": "perMile", "perMile": 1.30, "minCharge": 95},
        {"id": "log-courier-luton", "name": "One-Off Courier \u2014 Luton", "resource": "log-luton", "type": "perMile", "perMile": 1.60, "minCharge": 145},
        {"id": "log-driver-transit", "name": "Dedicated Driver + Van \u2014 Transit", "resource": "log-transit", "type": "daily", "daily": 295},
        {"id": "log-driver-luton", "name": "Dedicated Driver + Van \u2014 Luton", "resource": "log-luton", "type": "daily", "daily": 395},
        {"id": "log-ld-transit", "name": "Long-Distance Logistics \u2014 Transit", "resource": "log-transit", "type": "perMile", "perMile": 1.40, "minCharge": 0},
        {"id": "log-ld-luton", "name": "Long-Distance Logistics \u2014 Luton", "resource": "log-luton", "type": "perMileDrops", "perMile": 1.75, "perDrop": 20, "minCharge": 0},
        {"id": "log-contract", "name": "Contract Logistics (Monthly)", "resource": "log-transit", "type": "contract", "monthly": 2450},
    ],
}


def current_config() -> Dict[str, Any]:
    """Snapshot of the live pricing tables (what /api/config returns)."""
    return {"categories": list(CATEGORIES), "packages": {k: list(v) for k, v in PACKAGES.items()},
            "resources": list(RESOURCES), "timeSlots": list(TIME_SLOTS), "vatRate": VAT_RATE}


def apply_website_config(cfg: Dict[str, Any]) -> None:
    """Replace the pricing tables with the live website's config.

    Mutates the module-level containers IN PLACE so every `from pricing import ...`
    reference (server.py) sees the new values without re-importing.
    """
    global VAT_RATE
    CATEGORIES[:] = list(cfg["categories"])
    PACKAGES.clear()
    PACKAGES.update({k: list(v) for k, v in cfg["packages"].items()})
    RESOURCES[:] = list(cfg["resources"])
    TIME_SLOTS[:] = list(cfg["timeSlots"])
    VAT_RATE = float(cfg["vatRate"])
    for r in RESOURCES:
        RESOURCE_CAPACITY.setdefault(r["id"], DEFAULT_CAPACITY)


def find_package(category: str, package_id: str) -> Optional[Pkg]:
    for p in PACKAGES.get(category, []):
        if p["id"] == package_id:
            return p
    return None


def _int(v: Any, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def _rental_days_for_period(period: str, qty: int) -> int:
    if period == "Weekly":
        return qty * 7
    if period == "Monthly":
        return qty * 30
    return qty  # Daily


def _price_rental(pkg: Pkg, f: Fields) -> LineItems:
    period = f.get("rentalPeriod") or "Daily"
    qty = max(1, _int(f.get("quantity"), 1))
    items = [{"label": f"{pkg['name']} \u2014 {period} \u00d7 {qty}", "amount": pkg["rates"].get(period, 0) * qty}]
    if f.get("excessWaiver"):
        days = _rental_days_for_period(period, qty)
        items.append({"label": f"Excess waiver (\u00a312/day \u00d7 {days})", "amount": 12 * days})
    if period == "Daily" and f.get("extraMiles"):
        miles = max(0, _int(f.get("extraMiles")))
        cost = round(miles * 0.25, 2)
        if cost > 0:
            items.append({"label": f"Extra miles ({miles} \u00d7 \u00a30.25)", "amount": cost})
    return items


def _price_hourly(pkg: Pkg, f: Fields) -> LineItems:
    hours = max(pkg["minHours"], _int(f.get("hours"), pkg["minHours"]))
    return [{"label": f"{pkg['name']} \u2014 {hours} hrs \u00d7 \u00a3{pkg['hourly']}", "amount": pkg["hourly"] * hours}]


def _price_fixed(pkg: Pkg, f: Fields) -> LineItems:
    return [{"label": pkg["name"], "amount": pkg["fixed"]}]


def _price_per_mile(pkg: Pkg, f: Fields) -> LineItems:
    miles = max(0, _int(f.get("miles")))
    calc = round(miles * pkg["perMile"], 2)
    min_charge = pkg.get("minCharge", 0)
    charged = max(calc, min_charge)
    suffix = f" (min \u00a3{min_charge})" if calc < min_charge else ""
    items = [{"label": f"{pkg['name']} \u2014 {miles} mi \u00d7 \u00a3{pkg['perMile']}{suffix}", "amount": charged}]
    if pkg.get("labour"):
        items.append({"label": "Loading & offloading labour", "amount": pkg["labour"]})
    return items


def _price_per_mile_drops(pkg: Pkg, f: Fields) -> LineItems:
    miles = max(0, _int(f.get("miles")))
    items = [{"label": f"{pkg['name']} \u2014 {miles} mi \u00d7 \u00a3{pkg['perMile']}", "amount": round(miles * pkg["perMile"], 2)}]
    drops = max(0, _int(f.get("extraDrops")))
    if drops > 0:
        items.append({"label": f"Extra drops ({drops} \u00d7 \u00a3{pkg['perDrop']})", "amount": drops * pkg["perDrop"]})
    return items


def _price_daily(pkg: Pkg, f: Fields) -> LineItems:
    days = max(1, _int(f.get("days"), 1))
    return [{"label": f"{pkg['name']} \u2014 {days} day(s) \u00d7 \u00a3{pkg['daily']}", "amount": pkg["daily"] * days}]


def _price_contract(pkg, f):
    months = max(3, _int(f.get("months"), 3))
    return [{"label": f"{pkg['name']} \u2014 {months} month(s) \u00d7 \u00a3{pkg['monthly']}", "amount": pkg["monthly"] * months}]


def _price_stairs(f: Fields) -> LineItems:
    flights = max(0, _int(f.get("stairs")))
    if flights > 0:
        return [{"label": f"Stairs ({flights} flight(s) \u00d7 \u00a325)", "amount": flights * 25}]
    return []


_PRICERS = {
    "rental": _price_rental,
    "hourly": _price_hourly,
    "fixed": _price_fixed,
    "perMile": _price_per_mile,
    "perMileDrops": _price_per_mile_drops,
    "daily": _price_daily,
    "contract": _price_contract,
}


def compute_quote(pkg: Optional[Pkg], fields: Optional[Fields]) -> Dict[str, Any]:
    """Return dict {subtotal, vat, total, breakdown:[{label,amount}]}.

    Pricing per package type is delegated to a small pure helper (see _PRICERS),
    keeping this function flat and easy to test.
    """
    if not pkg:
        return {"subtotal": 0.0, "vat": 0.0, "total": 0.0, "breakdown": []}
    f = fields or {}
    pricer = _PRICERS.get(pkg["type"])
    breakdown = (pricer(pkg, f) if pricer else []) + _price_stairs(f)
    subtotal = round(sum(item["amount"] for item in breakdown), 2)
    vat = round(subtotal * VAT_RATE, 2)
    total = round(subtotal + vat, 2)
    return {"subtotal": subtotal, "vat": vat, "total": total, "breakdown": breakdown}


def slots_conflict(a: str, b: str) -> bool:
    if a == b:
        return True
    if a.startswith("Full Day") or b.startswith("Full Day"):
        return True
    return False
