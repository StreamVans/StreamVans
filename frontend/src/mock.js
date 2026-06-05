// ============================================================
// StreamVans Ltd - Mock data & pricing engine (frontend-only)
// Bookings & blocks persist in browser localStorage.
// All prices are EXCLUSIVE of VAT (20% added at checkout).
// ============================================================

export const BRAND = {
  name: "StreamVans Ltd",
  logo: "https://customer-assets.emergentagent.com/job_pro-website-design-1/artifacts/37pbu6gj_ChatGPT%20Image%20May%2028%2C%202026%2C%2011_24_42%20PM.png",
  ukMap: "https://customer-assets.emergentagent.com/job_pro-website-design-1/artifacts/iokitzay_StreamVans%20UK%20Map.jpg",
  phone: "01382 699 500",
  whatsapp: "+44 7538 012312",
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

// ---- Packages per category ----
// type defines how the dynamic quote is computed.
export const PACKAGES = {
  "Vehicle Rental": [
    { id: "car-manual", name: "Small/Medium Car (Manual)", resource: "rent-manual", type: "rental",
      rates: { Daily: 40, Weekly: 255, Monthly: 795 } },
    { id: "car-auto", name: "Small/Medium Car (Automatic)", resource: "rent-auto", type: "rental",
      rates: { Daily: 50, Weekly: 315, Monthly: 995 } },
    { id: "rent-transit", name: "Transit Van", resource: "rent-transit", type: "rental",
      rates: { Daily: 74, Weekly: 425, Monthly: 1395 } },
    { id: "rent-luton", name: "Luton Van (with Tail Lift)", resource: "rent-luton", type: "rental",
      rates: { Daily: 101, Weekly: 575, Monthly: 1850 } },
  ],
  "Removals": [
    { id: "rem-1man", name: "1 Man + Transit Van", resource: "rem-transit", type: "hourly",
      hourly: 50, minHours: 2, best: "Small jobs & single items" },
    { id: "rem-2man", name: "2 Men + Large Van", resource: "rem-transit", type: "hourly",
      hourly: 70, minHours: 3, best: "1–2 bed flats" },
    { id: "rem-3man", name: "3 Men + Luton Van (Tail Lift)", resource: "rem-luton", type: "hourly",
      hourly: 94, minHours: 4, best: "3+ bed houses & heavy loads" },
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

export const STAFF_CREDENTIALS = { email: "staff@streamvans.com", password: "StreamVans2026!" };

// ---------------- Pricing engine ----------------
export function getPackages(category) {
  return PACKAGES[category] || [];
}
export function findPackage(category, packageId) {
  return (PACKAGES[category] || []).find((p) => p.id === packageId);
}

// returns { subtotal, breakdown: [{label, amount}] }
export function computeQuote(pkg, fields) {
  if (!pkg) return { subtotal: 0, breakdown: [] };
  const f = fields || {};
  const breakdown = [];
  let subtotal = 0;

  switch (pkg.type) {
    case "rental": {
      const period = f.rentalPeriod || "Daily";
      const qty = Math.max(1, parseInt(f.quantity || 1, 10));
      const rate = pkg.rates[period];
      const base = rate * qty;
      subtotal += base;
      breakdown.push({ label: `${pkg.name} — ${period} × ${qty}`, amount: base });
      if (f.excessWaiver) {
        const days = period === "Daily" ? qty : period === "Weekly" ? qty * 7 : qty * 30;
        const waiver = 12 * days;
        subtotal += waiver;
        breakdown.push({ label: `Excess waiver (£12/day × ${days})`, amount: waiver });
      }
      if (period === "Daily" && f.extraMiles) {
        const miles = Math.max(0, parseInt(f.extraMiles, 10) || 0);
        const cost = +(miles * 0.25).toFixed(2);
        if (cost > 0) { subtotal += cost; breakdown.push({ label: `Extra miles (${miles} × £0.25)`, amount: cost }); }
      }
      break;
    }
    case "hourly": {
      const hours = Math.max(pkg.minHours, parseInt(f.hours || pkg.minHours, 10));
      const base = pkg.hourly * hours;
      subtotal += base;
      breakdown.push({ label: `${pkg.name} — ${hours} hrs × £${pkg.hourly}`, amount: base });
      break;
    }
    case "fixed": {
      subtotal += pkg.fixed;
      breakdown.push({ label: pkg.name, amount: pkg.fixed });
      break;
    }
    case "perMile": {
      const miles = Math.max(0, parseInt(f.miles || 0, 10));
      const calc = +(miles * pkg.perMile).toFixed(2);
      const charged = Math.max(calc, pkg.minCharge || 0);
      subtotal += charged;
      breakdown.push({ label: `${pkg.name} — ${miles} mi × £${pkg.perMile}${calc < (pkg.minCharge||0) ? ` (min £${pkg.minCharge})` : ""}`, amount: charged });
      break;
    }
    case "perMileDrops": {
      const miles = Math.max(0, parseInt(f.miles || 0, 10));
      const drops = Math.max(0, parseInt(f.extraDrops || 0, 10));
      const mileCost = +(miles * pkg.perMile).toFixed(2);
      subtotal += mileCost;
      breakdown.push({ label: `${pkg.name} — ${miles} mi × £${pkg.perMile}`, amount: mileCost });
      if (drops > 0) {
        const dropCost = drops * pkg.perDrop;
        subtotal += dropCost;
        breakdown.push({ label: `Extra drops (${drops} × £${pkg.perDrop})`, amount: dropCost });
      }
      break;
    }
    case "daily": {
      const days = Math.max(1, parseInt(f.days || 1, 10));
      const base = pkg.daily * days;
      subtotal += base;
      breakdown.push({ label: `${pkg.name} — ${days} day(s) × £${pkg.daily}`, amount: base });
      break;
    }
    case "contract": {
      const months = Math.max(3, parseInt(f.months || 3, 10));
      const base = pkg.monthly * months;
      subtotal += base;
      breakdown.push({ label: `${pkg.name} — ${months} month(s) × £${pkg.monthly}`, amount: base });
      break;
    }
    default:
      break;
  }

  // Stairs add-on (removals)
  if (f.stairs) {
    const flights = Math.max(0, parseInt(f.stairs, 10) || 0);
    if (flights > 0) {
      const cost = flights * 25;
      subtotal += cost;
      breakdown.push({ label: `Stairs (${flights} flight(s) × £25)`, amount: cost });
    }
  }

  return { subtotal: +subtotal.toFixed(2), breakdown };
}

export const gbp = (n) => `£${Number(n || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ---------------- localStorage store ----------------
const BOOKINGS_KEY = "sv_bookings";
const BLOCKS_KEY = "sv_blocks";

export function loadBookings() {
  try { return JSON.parse(localStorage.getItem(BOOKINGS_KEY)) || []; } catch { return []; }
}
export function saveBookings(list) {
  localStorage.setItem(BOOKINGS_KEY, JSON.stringify(list));
}
export function loadBlocks() {
  try { return JSON.parse(localStorage.getItem(BLOCKS_KEY)) || []; } catch { return []; }
}
export function saveBlocks(list) {
  localStorage.setItem(BLOCKS_KEY, JSON.stringify(list));
}

export function genBookingId() {
  const d = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `SV-${stamp}-${rand}`;
}

// Is a resource available on a date+slot? Full Day blocks everything; any slot
// conflicts with Full Day.
export function isResourceAvailable(resourceId, date, slot, bookings, blocks) {
  const conflicts = (entry) => {
    if (entry.resource !== resourceId || entry.date !== date) return false;
    if (entry.status === "Cancelled") return false;
    const a = entry.slot, b = slot;
    if (a === b) return true;
    if (a.startsWith("Full Day") || b.startsWith("Full Day")) return true;
    return false;
  };
  const taken = [...bookings, ...blocks].some(conflicts);
  return !taken;
}
