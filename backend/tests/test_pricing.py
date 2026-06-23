"""Unit tests for the pricing engine (pricing.compute_quote).

These pin the exact behaviour of every package type + the stairs add-on so the
helper-function refactor cannot silently change customer prices. No network.
"""
from pricing import compute_quote, find_package, VAT_RATE


def q(category, package_id, **fields):
    pkg = find_package(category, package_id)
    return compute_quote(pkg, fields)


def test_none_package():
    assert compute_quote(None, {}) == {"subtotal": 0.0, "vat": 0.0, "total": 0.0, "breakdown": []}


def test_hourly_with_stairs():
    # rem-1man: £35/hr, min 2 hrs. 3 hrs (£105) + 1 flight (£25) = 130
    r = q("Removals", "rem-1man", hours=3, stairs=1)
    assert r["subtotal"] == 130.0
    assert r["vat"] == 26.0
    assert r["total"] == 156.0
    assert len(r["breakdown"]) == 2


def test_hourly_enforces_min_hours():
    r = q("Removals", "rem-1man", hours=1)  # below min 2 -> charged 2 x £35
    assert r["subtotal"] == 70.0


def test_rental_daily_with_waiver_and_miles():
    # rent-transit Daily £74 x2 = 148; waiver 12 x2 days = 24; 10 extra miles x0.25 = 2.5
    r = q("Vehicle Rental", "rent-transit", rentalPeriod="Daily", quantity=2, excessWaiver=True, extraMiles=10)
    assert r["subtotal"] == 174.5
    assert len(r["breakdown"]) == 3


def test_rental_weekly_waiver_days():
    # Weekly waiver days = qty*7. rent-transit Weekly £213 x1 = 213; waiver 12*7 = 84
    r = q("Vehicle Rental", "rent-transit", rentalPeriod="Weekly", quantity=1, excessWaiver=True)
    assert r["subtotal"] == 297.0


def test_fixed():
    r = q("Removals", "rem-fixed-transit")
    assert r["subtotal"] == 165.0


def test_per_mile_applies_min_charge():
    # rem-ld-transit £1.45/mi, min £180. 100 mi = 145 -> charged 180 + £100 labour = 280
    r = q("Removals", "rem-ld-transit", miles=100)
    assert r["subtotal"] == 280.0
    assert "(min" in r["breakdown"][0]["label"]
    assert r["breakdown"][1]["label"] == "Loading & offloading labour"
    assert r["breakdown"][1]["amount"] == 100


def test_per_mile_above_min():
    # 200 mi x 1.45 = 290 (> 180) + £100 labour = 390
    r = q("Removals", "rem-ld-transit", miles=200)
    assert r["subtotal"] == 390.0


def test_per_mile_drops():
    # log-ld-luton £1.75/mi + £20/drop. 50 mi = 87.5 + 3 drops*20 = 60 -> 147.5
    r = q("Logistics", "log-ld-luton", miles=50, extraDrops=3)
    assert r["subtotal"] == 147.5
    assert len(r["breakdown"]) == 2


def test_daily():
    r = q("Logistics", "log-driver-transit", days=2)  # £295 x2
    assert r["subtotal"] == 590.0


def test_contract_min_months():
    r = q("Logistics", "log-contract", months=1)  # min 3 -> 2450 x3
    assert r["subtotal"] == 7350.0


def test_vat_consistency():
    r = q("Logistics", "log-driver-luton", days=1)  # £395
    assert r["vat"] == round(r["subtotal"] * VAT_RATE, 2)
    assert r["total"] == round(r["subtotal"] + r["vat"], 2)
