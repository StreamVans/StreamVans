// ============================================================
// StreamVans Ltd - Mock data & pricing engine (frontend-only)
// Bookings & blocks persist in browser localStorage.
// All prices are EXCLUSIVE of VAT (20% added at checkout).
// ============================================================

export const BRAND = {
  name: "StreamVans Ltd",
  logo: "/streamvans-logo.png",
  ukMap: "/streamvans-coverage-map.png",
  phone: "01382 699 500",
  whatsapp: "+44 7538 012312",
  whatsapp2: "+44 7555 707685",
  email: "info@streamvans.com",
  website: "www.streamvans.com",
  base: "Dundee • Scotland • UK-wide Service",
  bank: { name: "StreamVans Ltd", sort: "04-06-05", account: "30391919" },
  paypal: "info@streamvans.com",
};

export const VAT_RATE = 0.2;

export const TIME_SLOTS = [
  "Morning 08:00–12:00",
  "Afternoon 12:00–17:00",
  "Evening 17:00–21:00",
  "Full Day 08:00–18:00",
];

// ---- Fleet / bookable resources (per category) ----
export const RESOURCES = [
  { id: "rent-transit", category: "Vehicle Rental", label: "Rental • Transit Van" },
  { id: "rent-luton", category: "Vehicle Rental", label: "Rental • Luton Van" },
  { id: "rent-manual", category: "Vehicle Rental", label: "Rental • Manual Car" },
  { id: "rent-auto", category: "Vehicle Rental", label: "Rental • Automatic Car" },
  { id: "rem-transit", category: "Removals", label: "Removals • Transit Van" },
  { id: "rem-luton", category: "Removals", label: "Removals • Luton Van" },
  { id: "log-transit", category: "Logistics", label: "Logistics • Transit Van" },
  { id: "log-luton", category: "Logistics", label: "Logistics • Luton Van" },
];

export const CATEGORIES = ["Vehicle Rental", "Logistics", "Removals"];

// ---- Real vehicle photos shown on the homepage fleet section + booking/quote previews ----
export const VEHICLE_IMAGES = {
  car: "https://images.unsplash.com/photo-1630019636119-6f3b65ce35dd?crop=entropy&cs=srgb&fm=jpg&q=85&w=1000",
  transit: "https://customer-assets.emergentagent.com/job_pro-website-design-1/artifacts/ixcn2jjx_transit%20van%20.png",
  luton: "https://customer-assets.emergentagent.com/job_pro-website-design-1/artifacts/miw8x2ed_luton%20box%20van.png",
  transporter: "https://images.unsplash.com/photo-1761917904658-2a9ecb84a169?crop=entropy&cs=srgb&fm=jpg&q=85&w=1000",
};

export const VEHICLE_LABEL = {
  car: "Small / Medium Car",
  transit: "Extra-Large Transit Van",
  luton: "Luton Van (Tail Lift)",
};

// Map a bookable package to its vehicle type so we can show the right photo.
export function vehicleKey(pkg) {
  const r = `${pkg?.resource || ""} ${pkg?.id || ""} ${pkg?.name || ""}`.toLowerCase();
  if (r.includes("luton")) return "luton";
  if (r.includes("transit") || r.includes("large van")) return "transit";
  if (r.includes("manual") || r.includes("auto") || r.includes("car")) return "car";
  return null;
}

export const vehicleImage = (pkg) => VEHICLE_IMAGES[vehicleKey(pkg)] || null;

// ---- Packages per category ----
// type defines how the dynamic quote is computed.
export const PACKAGES = {
  "Vehicle Rental": [
    { id: "car-manual", name: "Small/Medium Car (Manual)", resource: "rent-manual", type: "rental",
      rates: { Daily: 40, Weekly: 128, Monthly: 398 } },
    { id: "car-auto", name: "Small/Medium Car (Automatic)", resource: "rent-auto", type: "rental",
      rates: { Daily: 50, Weekly: 158, Monthly: 498 } },
    { id: "rent-transit", name: "Transit Van", resource: "rent-transit", type: "rental",
      rates: { Daily: 74, Weekly: 213, Monthly: 698 } },
    { id: "rent-luton", name: "Luton Van (with Tail Lift)", resource: "rent-luton", type: "rental",
      rates: { Daily: 101, Weekly: 288, Monthly: 925 } },
  ],
  "Removals": [
    { id: "rem-1man", name: "1 Man + Transit Van", resource: "rem-transit", type: "hourly",
      hourly: 35, minHours: 2, best: "Small jobs & single items" },
    { id: "rem-2man", name: "2 Men + Large Van", resource: "rem-transit", type: "hourly",
      hourly: 60, minHours: 2, best: "1–2 bed flats" },
    { id: "rem-3man", name: "3 Men + Luton Van (Tail Lift)", resource: "rem-luton", type: "hourly",
      hourly: 75, minHours: 3, best: "3+ bed houses & heavy loads" },
    { id: "rem-fixed-transit", name: "Local Fixed — Transit (≤2 hrs)", resource: "rem-transit", type: "fixed",
      fixed: 165, best: "Single pickup & drop-off within 20 miles" },
    { id: "rem-fixed-luton", name: "Local Fixed — Luton (≤3 hrs)", resource: "rem-luton", type: "fixed",
      fixed: 245, best: "Single pickup & drop-off within 20 miles" },
    { id: "rem-ld-transit", name: "Long Distance — Transit", resource: "rem-transit", type: "perMile",
      perMile: 1.45, minCharge: 180, best: "Long-distance removals" },
    { id: "rem-ld-luton", name: "Long Distance — Luton", resource: "rem-luton", type: "perMile",
      perMile: 1.70, minCharge: 250, best: "Long-distance removals" },
  ],
  "Logistics": [
    { id: "log-courier-transit", name: "One-Off Courier — Transit", resource: "log-transit", type: "perMile",
      perMile: 1.30, minCharge: 95, best: "One-off courier (man & van)" },
    { id: "log-courier-luton", name: "One-Off Courier — Luton", resource: "log-luton", type: "perMile",
      perMile: 1.60, minCharge: 145, best: "One-off courier (man & van)" },
    { id: "log-driver-transit", name: "Dedicated Driver + Van — Transit", resource: "log-transit", type: "daily",
      daily: 295, best: "Full day with driver" },
    { id: "log-driver-luton", name: "Dedicated Driver + Van — Luton", resource: "log-luton", type: "daily",
      daily: 395, best: "Full day with driver" },
    { id: "log-ld-transit", name: "Long-Distance Logistics — Transit", resource: "log-transit", type: "perMile",
      perMile: 1.40, minCharge: 0, best: "Per loaded mile" },
    { id: "log-ld-luton", name: "Long-Distance Logistics — Luton", resource: "log-luton", type: "perMileDrops",
      perMile: 1.75, perDrop: 20, minCharge: 0, best: "Per loaded mile + extra drops" },
    { id: "log-contract", name: "Contract Logistics (Monthly)", resource: "log-transit", type: "contract",
      monthly: 2450, best: "Dedicated van + driver, 3+ months" },
  ],
};

export const SERVICE_CARDS = [
  {
    icon: "Car",
    title: "Vehicle Rental Services",
    desc: "Self-drive rental for manual cars, automatic cars, Transit vans and Luton vans.",
    points: [
      "Daily, weekly and monthly options",
      "200 miles/day on daily rentals (extra £0.25/mile)",
      "Unlimited mileage on weekly & monthly rentals",
    ],
    from: "From £40/day",
  },
  {
    icon: "Home",
    title: "Removal Services",
    desc: "Home and office removals with Transit or Luton van, loading support and clear minimum charges.",
    points: [
      "Local & long-distance removals",
      "1, 2 or 3 man & van options",
      "Goods in Transit insurance to £10,000 included",
    ],
    from: "From £50/hour",
  },
  {
    icon: "Package",
    title: "Logistics & Courier",
    desc: "One-off courier, dedicated daily driver & van, long-distance logistics, and contract support.",
    points: [
      "Real-time tracking",
      "Tail-lift & pallet specialists",
      "15% off contracts of 3+ months",
    ],
    from: "From £1.30/mile",
  },
];

export const SPECIALIST_SERVICES = [
  {
    icon: "Truck",
    title: "Vehicle Transportation",
    desc: "Car transport and vehicle collection & delivery across Scotland and the UK — auction collections, dealer deliveries and long-distance car transport.",
    points: [
      "Car transport Scotland & UK-wide",
      "Auction & dealer vehicle delivery",
      "Vehicle collection and delivery service",
    ],
  },
  {
    icon: "GraduationCap",
    title: "Driving School Car Rental",
    desc: "Manual and automatic driving school car rental for instructors and learner drivers, including dual-control options and driving test car hire.",
    points: [
      "Manual & automatic driving school cars",
      "Dual-control car hire for instructors",
      "Learner driver & driving test car rental",
    ],
  },
];

export const AREAS = ["Dundee", "Perth", "Edinburgh", "Glasgow", "Aberdeen", "Fife"];

export const POLICIES = [
  { title: "Booking Terms & Conditions", body: "All bookings are subject to availability, accurate customer information, payment confirmation, access conditions, parking availability and service suitability. StreamVans Ltd may refuse or reschedule jobs where safety, legality, vehicle capacity or access conditions are unsuitable." },
  { title: "Cancellation & Refund Policy", body: "Customers should give as much notice as possible. Free date changes subject to availability; cancellation charges may apply within 48 hours; no-show or incorrect details may be chargeable. Deposit and refund rules confirmed at booking." },
  { title: "Vehicle Rental Agreement", body: "Self-drive rentals require valid licence checks, ID verification, address confirmation, insurance acceptance and customer responsibility for fines, fuel, damage, mileage excess, congestion/ULEZ/tolls and late return charges. Standard excess £750–£1,500; optional excess waiver from £12/day." },
  { title: "Insurance, Damage & Goods Policy", body: "Basic insurance is included where stated. Goods in Transit cover up to £10,000 (removals) and Cargo cover up to £15,000 per load (logistics). Public Liability £5 million. Customers must declare high-value or fragile items and take photos before loading." },
  { title: "Privacy Notice", body: "StreamVans collects customer contact details, booking information, payment status, job notes and agreement records to manage bookings, safety, payment, customer service and legal obligations. Data is stored securely and only shared with drivers, payment providers, insurers or legal authorities where necessary." },
];

export const INSURANCE = [
  { title: "Vehicle Rental (Self-Drive)", items: ["Basic insurance included with every rental", "Standard excess £750–£1,500 by vehicle", "Optional Excess Waiver from £12/day"] },
  { title: "Removal & Man & Van", items: ["Goods in Transit insurance up to £10,000 included", "Higher cover available on request", "Public Liability Insurance £5 million"] },
  { title: "Logistics & Courier", items: ["Cargo insurance up to £15,000 per load", "Full Goods in Transit & Public Liability cover", "Enhanced cover for high-value items"] },
];

export const STAFF_LOGIN_HINT = "Use your StreamVans staff account credentials.";

// ---------------- Pricing engine ----------------
export function getPackages(category) {
  return PACKAGES[category] || [];
}
export function findPackage(category, packageId) {
  return (PACKAGES[category] || []).find((p) => p.id === packageId);
}

// returns { subtotal, breakdown: [{label, amount}] }
// Pricing per package type is delegated to small pure helpers (PRICERS) so the
// public computeQuote stays flat. Must mirror backend pricing.py exactly.
function rentalDaysForPeriod(period, qty) {
  if (period === "Weekly") return qty * 7;
  if (period === "Monthly") return qty * 30;
  return qty; // Daily
}

function priceRental(pkg, f) {
  const period = f.rentalPeriod || "Daily";
  const qty = Math.max(1, parseInt(f.quantity || 1, 10));
  const items = [{ label: `${pkg.name} — ${period} × ${qty}`, amount: pkg.rates[period] * qty }];
  if (f.excessWaiver) {
    const days = rentalDaysForPeriod(period, qty);
    items.push({ label: `Excess waiver (£12/day × ${days})`, amount: 12 * days });
  }
  if (period === "Daily" && f.extraMiles) {
    const miles = Math.max(0, parseInt(f.extraMiles, 10) || 0);
    const cost = +(miles * 0.25).toFixed(2);
    if (cost > 0) items.push({ label: `Extra miles (${miles} × £0.25)`, amount: cost });
  }
  return items;
}

function priceHourly(pkg, f) {
  const hours = Math.max(pkg.minHours, parseInt(f.hours || pkg.minHours, 10));
  return [{ label: `${pkg.name} — ${hours} hrs × £${pkg.hourly}`, amount: pkg.hourly * hours }];
}

function priceFixed(pkg) {
  return [{ label: pkg.name, amount: pkg.fixed }];
}

function pricePerMile(pkg, f) {
  const miles = Math.max(0, parseInt(f.miles || 0, 10));
  const calc = +(miles * pkg.perMile).toFixed(2);
  const minCharge = pkg.minCharge || 0;
  const charged = Math.max(calc, minCharge);
  const suffix = calc < minCharge ? ` (min £${pkg.minCharge})` : "";
  return [{ label: `${pkg.name} — ${miles} mi × £${pkg.perMile}${suffix}`, amount: charged }];
}

function pricePerMileDrops(pkg, f) {
  const miles = Math.max(0, parseInt(f.miles || 0, 10));
  const items = [{ label: `${pkg.name} — ${miles} mi × £${pkg.perMile}`, amount: +(miles * pkg.perMile).toFixed(2) }];
  const drops = Math.max(0, parseInt(f.extraDrops || 0, 10));
  if (drops > 0) items.push({ label: `Extra drops (${drops} × £${pkg.perDrop})`, amount: drops * pkg.perDrop });
  return items;
}

function priceDaily(pkg, f) {
  const days = Math.max(1, parseInt(f.days || 1, 10));
  return [{ label: `${pkg.name} — ${days} day(s) × £${pkg.daily}`, amount: pkg.daily * days }];
}

function priceContract(pkg, f) {
  const months = Math.max(3, parseInt(f.months || 3, 10));
  return [{ label: `${pkg.name} — ${months} month(s) × £${pkg.monthly}`, amount: pkg.monthly * months }];
}

function priceStairs(f) {
  const flights = Math.max(0, parseInt(f.stairs || 0, 10));
  return flights > 0 ? [{ label: `Stairs (${flights} flight(s) × £25)`, amount: flights * 25 }] : [];
}

const PRICERS = {
  rental: priceRental,
  hourly: priceHourly,
  fixed: priceFixed,
  perMile: pricePerMile,
  perMileDrops: pricePerMileDrops,
  daily: priceDaily,
  contract: priceContract,
};

export function computeQuote(pkg, fields) {
  if (!pkg) return { subtotal: 0, breakdown: [] };
  const f = fields || {};
  const pricer = PRICERS[pkg.type];
  const breakdown = [...(pricer ? pricer(pkg, f) : []), ...priceStairs(f)];
  const subtotal = +breakdown.reduce((sum, item) => sum + item.amount, 0).toFixed(2);
  return { subtotal, breakdown };
}

export const gbp = (n) => `£${Number(n || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

