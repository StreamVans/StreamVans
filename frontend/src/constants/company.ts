// Company facts copied verbatim from streamvans.com (source of truth).
export const COMPANY = {
  name: "StreamVans Ltd",
  shortName: "StreamVans",
  tagline: "The UK's Trusted Logistics & Transport Marketplace",
  description:
    "Verified drivers and movers for home & office removals, single-item deliveries and business deliveries & parcel rounds across the UK.",
  phoneDisplay: "01382 699 500",
  phoneDial: "+441382699500",
  whatsapp: "447555707685",
  whatsappDisplay: "+44 7555 707685",
  email: "info@streamvans.com",
  website: "www.streamvans.com",
  websiteUrl: "https://www.streamvans.com",
  tradingAddress: "Dundee, Scotland",
  registeredOffice: "66 Paul Street, London EC2A 4NA",
  companyNo: "17031132",
  commissionRate: 0.05,
  commissionPct: "5%",
  driverKeepPct: "95%",
  depositRate: 0.3,
  depositPct: "30%",
  vatRate: 0.2,
  insurance: {
    goodsInTransit: "£20,000",
    cargo: "£15,000 per load",
    publicLiability: "£5 million",
    employersLiability: "£10 million",
  },
};

export const HERO_IMAGE = "https://www.streamvans.com/fleet/sv-fleet.jpg";
export const COVERAGE_MAP = "https://www.streamvans.com/streamvans-coverage-map.png";
export const WAREHOUSE_IMAGE =
  "https://images.unsplash.com/photo-1587293852726-70cdb56c2866?auto=compress&cs=tinysrgb&w=1200&q=80";

export const TRUST_BADGES = [
  { label: "Verified Drivers", icon: "shield-checkmark" },
  { label: "Secure Payments", icon: "lock-closed" },
  { label: "Nationwide Coverage", icon: "map" },
  { label: "Insured Partners", icon: "umbrella" },
  { label: "Live Tracking", icon: "navigate" },
  { label: "Customer Protection", icon: "ribbon" },
];

export type ServiceKey =
  | "removals"
  | "single_item"
  | "logistics"
  | "vehicle_transport"
  | "van_hire"
  | "driving_school";

export const SERVICES: {
  key: ServiceKey;
  title: string;
  tagline: string;
  description: string;
  features: string[];
  price?: string;
  icon: string;
}[] = [
  {
    key: "removals",
    title: "Removals",
    tagline: "Home & office removals with verified, insured movers.",
    description:
      "From single-item moves to full house and office relocations, StreamVans provides careful, professional removals across Dundee, Scotland and the UK. Goods in Transit insurance up to £20,000 is included on every job.",
    features: ["House Removals", "Flat Removals", "Office Removals", "Student Moves", "Furniture Transport"],
    price: "From £35/hour",
    icon: "home",
  },
  {
    key: "single_item",
    title: "Single Item Delivery",
    tagline: "Sofas, beds, appliances & marketplace pickups, delivered safely.",
    description:
      "Single items, marketplace pickups and large furniture delivered safely. Ideal for sofas, beds, appliances and online purchases.",
    features: ["Furniture", "Appliances", "Marketplace pickups", "Same-day options"],
    icon: "cube",
  },
  {
    key: "logistics",
    title: "Logistics Deliveries",
    tagline: "Same-day, multi-drop and courier deliveries UK-wide.",
    description:
      "Same-day, multi-drop and courier deliveries across the UK. Cargo cover up to £15,000 per load is included where stated.",
    features: ["Same-day delivery", "Multi-drop routes", "Courier", "Last-mile"],
    icon: "swap-horizontal",
  },
  {
    key: "vehicle_transport",
    title: "Vehicle Transport",
    tagline: "Car transport, auction collection & dealer delivery.",
    description:
      "Car transport UK-wide on secure, insured multi-car carriers. Auction collection, dealer delivery and non-runner recovery.",
    features: ["Car transport UK-wide", "Auction & dealer delivery", "Non-runner recovery"],
    icon: "car-sport",
  },
  {
    key: "van_hire",
    title: "Van Hire",
    tagline: "Self-drive or with-driver Transit & Luton van hire.",
    description:
      "Self-drive or with-driver Transit and Luton van hire. Clean, well-maintained and fully insured vehicles, transparently priced.",
    features: ["Self-drive", "With driver", "Transit & Luton", "Daily / weekly / monthly"],
    icon: "bus",
  },
  {
    key: "driving_school",
    title: "Driving School Vehicles",
    tagline: "Manual & automatic lesson and dual-control cars.",
    description:
      "Manual and automatic lesson and dual-control cars for driving instructors and learners. Economical and well-maintained.",
    features: ["Manual & automatic", "Dual-control", "Lesson cars"],
    icon: "school",
  },
];

export const FLEET = [
  {
    key: "transit",
    name: "Large Transit Van LWB",
    spec: "High-roof LWB • up to ~1,200kg",
    uses: ["House & flat moves", "Business deliveries", "Furniture transport"],
    image: "https://www.streamvans.com/fleet/sv-transit.jpg",
  },
  {
    key: "luton",
    name: "Luton Van with Tail Lift",
    spec: "Box body • tail lift • large capacity",
    uses: ["3+ bed removals", "Heavy & bulky items", "Pallets & appliances"],
    image: "https://www.streamvans.com/fleet/sv-luton.jpg",
  },
  {
    key: "small_car",
    name: "Small / Medium Car",
    spec: "Manual & automatic • economical",
    uses: ["Driving lessons", "Self-drive hire", "City driving"],
    image:
      "https://images.unsplash.com/photo-1630019636119-6f3b65ce35dd?crop=entropy&cs=srgb&fm=jpg&q=85&w=1000",
  },
  {
    key: "transporter",
    name: "Vehicle Transporter",
    spec: "Multi-car carrier • secure & insured",
    uses: ["Car transport UK-wide", "Auction & dealer delivery", "Non-runner recovery"],
    image:
      "https://images.unsplash.com/photo-1761917904658-2a9ecb84a169?crop=entropy&cs=srgb&fm=jpg&q=85&w=1000",
  },
];

export const VEHICLES = [
  { key: "small_car", label: "Small / Medium Car" },
  { key: "transit", label: "Transit Van (LWB)" },
  { key: "luton", label: "Luton Van (Tail Lift)" },
  { key: "transporter", label: "Vehicle Transporter" },
];

export const SERVICE_AREAS = [
  "Dundee", "Perth", "Angus", "Fife", "Edinburgh", "Glasgow", "Aberdeen", "Stirling",
  "Inverness", "Falkirk", "Kirkcaldy", "St Andrews", "Manchester", "Birmingham", "London",
];

export const HOW_IT_WORKS_CUSTOMER = [
  "Post your job",
  "Receive competitive quotes",
  "Choose your preferred transporter",
  "Pay securely",
  "Track your job",
  "Leave a review",
];

export const HOW_IT_WORKS_DRIVER = [
  "Register for free",
  "Upload your documents",
  "Get verified",
  "Bid for jobs",
  "Complete the work",
  "Get paid",
];

export const DRIVER_BENEFITS = [
  { title: "Free registration", desc: "Join the network at no cost — no sign-up fees.", icon: "gift" },
  { title: "No monthly fees", desc: "Keep more of what you earn. No subscriptions required.", icon: "cash" },
  { title: "Access to jobs", desc: "Bid on a steady stream of customer jobs near you.", icon: "briefcase" },
  { title: "Weekly payouts", desc: "Reliable payments released after each completed job.", icon: "calendar" },
  { title: "Nationwide opportunities", desc: "Work local or long-distance, right across the UK.", icon: "map" },
];

export const DOC_TYPES = [
  { key: "licence", label: "Driving Licence", icon: "card", required: true },
  { key: "insurance", label: "Insurance", icon: "shield-checkmark", required: true },
  { key: "goods_in_transit", label: "Goods in Transit", icon: "cube", required: true },
  { key: "public_liability", label: "Public Liability", icon: "umbrella", required: true },
  { key: "mot", label: "MOT Certificate", icon: "checkmark-circle", required: true },
  { key: "v5", label: "V5 / Logbook", icon: "document-text", required: false },
  { key: "vehicle_photo", label: "Vehicle Photos", icon: "camera", required: true },
];

export const WHATSAPP_MESSAGES = {
  book:
    "Hello StreamVans, I want to book a removal. Pickup postcode: ____. Drop-off postcode: ____. Date: ____. Items: ____.",
  photos: "Hello StreamVans, I'd like to send item photos to get a quote.",
  urgent: "Hello StreamVans, I need an urgent quote please.",
  track: (ref?: string) =>
    `Hello StreamVans, I'd like to track my booking. Reference: ${ref || "____"}.`,
};
