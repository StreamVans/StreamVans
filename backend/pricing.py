"""StreamVans Ltd - server-side pricing engine & resource definitions.
Source of truth for all prices (mirrors the frontend price list). VAT 20%.
All prices EXCLUSIVE of VAT.
"""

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

PACKAGES = {
    "Vehicle Rental": [
        {"id": "car-manual", "name": "Small/Medium Car (Manual)", "resource": "rent-manual", "type": "rental",
         "rates": {"Daily": 40, "Weekly": 255, "Monthly": 795}},
        {"id": "car-auto", "name": "Small/Medium Car (Automatic)", "resource": "rent-auto", "type": "rental",
         "rates": {"Daily": 50, "Weekly": 315, "Monthly": 995}},
        {"id": "rent-transit", "name": "Transit Van", "resource": "rent-transit", "type": "rental",
         "rates": {"Daily": 74, "Weekly": 425, "Monthly": 1395}},
        {"id": "rent-luton", "name": "Luton Van (with Tail Lift)", "resource": "rent-luton", "type": "rental",
         "rates": {"Daily": 101, "Weekly": 575, "Monthly": 1850}},
    ],
    "Removals": [
        {"id": "rem-1man", "name": "1 Man + Transit Van", "resource": "rem-transit", "type": "hourly", "hourly": 50, "minHours": 2},
        {"id": "rem-2man", "name": "2 Men + Large Van", "resource": "rem-transit", "type": "hourly", "hourly": 70, "minHours": 3},
        {"id": "rem-3man", "name": "3 Men + Luton Van (Tail Lift)", "resource": "rem-luton", "type": "hourly", "hourly": 94, "minHours": 4},
        {"id": "rem-fixed-transit", "name": "Local Fixed \u2014 Transit (\u22642 hrs)", "resource": "rem-transit", "type": "fixed", "fixed": 165},
        {"id": "rem-fixed-luton", "name": "Local Fixed \u2014 Luton (\u22643 hrs)", "resource": "rem-luton", "type": "fixed", "fixed": 245},
        {"id": "rem-ld-transit", "name": "Long Distance \u2014 Transit", "resource": "rem-transit", "type": "perMile", "perMile": 1.45, "minCharge": 180},
        {"id": "rem-ld-luton", "name": "Long Distance \u2014 Luton", "resource": "rem-luton", "type": "perMile", "perMile": 1.70, "minCharge": 250},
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


def find_package(category, package_id):
    for p in PACKAGES.get(category, []):
        if p["id"] == package_id:
            return p
    return None


def _int(v, default=0):
    try:
        return int(v)
    except (TypeError, ValueError):
        return default


def compute_quote(pkg, fields):
    """Return dict {subtotal, vat, total, breakdown:[{label,amount}]}."""
    if not pkg:
        return {"subtotal": 0.0, "vat": 0.0, "total": 0.0, "breakdown": []}
    f = fields or {}
    breakdown = []
    subtotal = 0.0
    t = pkg["type"]

    if t == "rental":
        period = f.get("rentalPeriod") or "Daily"
        qty = max(1, _int(f.get("quantity"), 1))
        rate = pkg["rates"].get(period, 0)
        base = rate * qty
        subtotal += base
        breakdown.append({"label": f"{pkg['name']} \u2014 {period} \u00d7 {qty}", "amount": base})
        if f.get("excessWaiver"):
            days = qty if period == "Daily" else qty * 7 if period == "Weekly" else qty * 30
            waiver = 12 * days
            subtotal += waiver
            breakdown.append({"label": f"Excess waiver (\u00a312/day \u00d7 {days})", "amount": waiver})
        if period == "Daily" and f.get("extraMiles"):
            miles = max(0, _int(f.get("extraMiles")))
            cost = round(miles * 0.25, 2)
            if cost > 0:
                subtotal += cost
                breakdown.append({"label": f"Extra miles ({miles} \u00d7 \u00a30.25)", "amount": cost})
    elif t == "hourly":
        hours = max(pkg["minHours"], _int(f.get("hours"), pkg["minHours"]))
        base = pkg["hourly"] * hours
        subtotal += base
        breakdown.append({"label": f"{pkg['name']} \u2014 {hours} hrs \u00d7 \u00a3{pkg['hourly']}", "amount": base})
    elif t == "fixed":
        subtotal += pkg["fixed"]
        breakdown.append({"label": pkg["name"], "amount": pkg["fixed"]})
    elif t == "perMile":
        miles = max(0, _int(f.get("miles")))
        calc = round(miles * pkg["perMile"], 2)
        charged = max(calc, pkg.get("minCharge", 0))
        subtotal += charged
        suffix = f" (min \u00a3{pkg['minCharge']})" if calc < pkg.get("minCharge", 0) else ""
        breakdown.append({"label": f"{pkg['name']} \u2014 {miles} mi \u00d7 \u00a3{pkg['perMile']}{suffix}", "amount": charged})
    elif t == "perMileDrops":
        miles = max(0, _int(f.get("miles")))
        drops = max(0, _int(f.get("extraDrops")))
        mile_cost = round(miles * pkg["perMile"], 2)
        subtotal += mile_cost
        breakdown.append({"label": f"{pkg['name']} \u2014 {miles} mi \u00d7 \u00a3{pkg['perMile']}", "amount": mile_cost})
        if drops > 0:
            dc = drops * pkg["perDrop"]
            subtotal += dc
            breakdown.append({"label": f"Extra drops ({drops} \u00d7 \u00a3{pkg['perDrop']})", "amount": dc})
    elif t == "daily":
        days = max(1, _int(f.get("days"), 1))
        base = pkg["daily"] * days
        subtotal += base
        breakdown.append({"label": f"{pkg['name']} \u2014 {days} day(s) \u00d7 \u00a3{pkg['daily']}", "amount": base})
    elif t == "contract":
        months = max(3, _int(f.get("months"), 3))
        base = pkg["monthly"] * months
        subtotal += base
        breakdown.append({"label": f"{pkg['name']} \u2014 {months} month(s) \u00d7 \u00a3{pkg['monthly']}", "amount": base})

    if f.get("stairs"):
        flights = max(0, _int(f.get("stairs")))
        if flights > 0:
            cost = flights * 25
            subtotal += cost
            breakdown.append({"label": f"Stairs ({flights} flight(s) \u00d7 \u00a325)", "amount": cost})

    subtotal = round(subtotal, 2)
    vat = round(subtotal * VAT_RATE, 2)
    total = round(subtotal + vat, 2)
    return {"subtotal": subtotal, "vat": vat, "total": total, "breakdown": breakdown}


def slots_conflict(a, b):
    if a == b:
        return True
    if a.startswith("Full Day") or b.startswith("Full Day"):
        return True
    return False
