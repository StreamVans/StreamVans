// ============================================================
// StreamVans Ltd - Marketing content & multi-page data
// (Booking/pricing logic stays in mock.js)
// ============================================================

export const IMAGES = {
  heroVan: "https://images.unsplash.com/photo-1633804305751-1d6ee641847f?crop=entropy&cs=srgb&fm=jpg&q=85&w=1600",
  heroCarVan: "/fleet/hero-car-van.jpg",
  transitVan: "/fleet/transit-van.jpg",
  transitVan2: "https://images.unsplash.com/photo-1628132259303-c72f8e20136e?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200",
  lutonVan: "/fleet/luton-van.jpg",
  deliveryVan: "https://images.pexels.com/photos/6407553/pexels-photo-6407553.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  moversLoading: "https://images.unsplash.com/photo-1698917414969-feade59e3343?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200",
  carTransporter: "/fleet/vehicle-transporter.jpg",
  carTransporter2: "https://images.pexels.com/photos/34539243/pexels-photo-34539243.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  flatbedTow: "/fleet/flatbed-recovery.jpg",
  houseRemoval: "https://images.unsplash.com/photo-1748282291775-22810ba98512?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200",
  whiteCarOpen: "https://images.pexels.com/photos/20475072/pexels-photo-20475072.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  whiteHatchback: "https://images.unsplash.com/photo-1641626448501-6e96fa997202?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200",
  drivingSchool: "https://images.pexels.com/photos/37112146/pexels-photo-37112146.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  manDriving: "https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?crop=entropy&cs=srgb&fm=jpg&q=85&w=1200",
};

// IMPORTANT: replace placeholders with real Companies House details
export const BUSINESS_INFO = {
  name: "StreamVans Ltd",
  companyNumber: "17031132",
  registeredAddress: "66 Paul Street, London EC2A 4NA",
  tradingAddress: "Dundee, Scotland",
  phone: "01382 699 500",
  mobile: "07538 012312",
  email: "info@streamvans.com",
  website: "www.streamvans.com",
  whatsapp: "+44 7538 012312",
  whatsapp2: "+44 7555 707685",
  base: "Dundee \u2022 Scotland \u2022 UK-wide Service",
};

export const DIRECTOR = {
  name: "Dr. Leonard M. Livingstone",
  role: "CEO & Director, StreamVans Ltd",
  photo: "/director.jpg",
  bio: [
    "Dr. Leonard M. Livingstone is the CEO and Director of StreamVans Ltd. With extensive experience in project management, logistics coordination, business operations, and customer service, he established StreamVans to provide reliable, affordable, and professional transport solutions across Scotland and the United Kingdom.",
    "Holding a PhD in Energy Economics & Policy from the University of Dundee and professional project management qualifications, Leonard combines strategic leadership with a practical commitment to customer satisfaction. His vision is to build StreamVans into one of the UK's most trusted transport, removals, vehicle hire, and logistics service providers.",
    "At StreamVans, every customer is treated with professionalism, integrity, and respect. Whether supporting a family move, a business delivery, or a vehicle transport service, Leonard and his team are committed to delivering dependable solutions and exceptional customer service.",
  ],
  quote: "Our goal is simple: to provide reliable transport services that customers can trust every time.",
  credentials: [
    "PhD & Project-Management Qualified",
    "Fully Insured Operations",
    "Scotland & UK-Wide Service",
    "Customer-First Guarantee",
  ],
};

export const TRUST_BADGES = [
  "Fully Insured",
  "Goods in Transit Insurance",
  "Public Liability Insurance",
  "Professional Drivers",
];

export const WHY_CHOOSE_US = [
  { icon: "PoundSterling", title: "Affordable Pricing", desc: "Clear, competitive rates with no hidden fees \u2014 instant quotes before you book." },
  { icon: "MapPinned", title: "Scotland & UK Coverage", desc: "Based in Dundee, serving Perth, Fife, Edinburgh, Glasgow, Aberdeen and the whole UK." },
  { icon: "UserCheck", title: "Experienced Drivers", desc: "Professional, vetted and friendly drivers who handle your goods with care." },
  { icon: "CalendarClock", title: "Flexible Booking", desc: "Book online 24/7, choose your date and slot, and manage everything in one place." },
  { icon: "Building2", title: "Business & Residential", desc: "From single-item moves to ongoing business logistics contracts." },
  { icon: "ShieldCheck", title: "Fully Insured", desc: "Goods in Transit and Public Liability cover on every job, for total peace of mind." },
  { icon: "Zap", title: "Same-Day Availability", desc: "Urgent move or delivery? Same-day slots available subject to fleet availability." },
  { icon: "Star", title: "Customer-Focused", desc: "Friendly support by phone, WhatsApp and email from quote to completion." },
];

export const HOW_IT_WORKS = [
  { step: "1", title: "Get a Quote", desc: "Tell us your pickup, destination and service \u2014 get an instant price including VAT." },
  { step: "2", title: "Book & Confirm", desc: "Choose your date and slot, accept the agreement and pay online, by bank transfer or on site." },
  { step: "3", title: "We Handle It", desc: "Our professional, insured drivers complete your move, delivery or transport on time." },
  { step: "4", title: "Receipt & Support", desc: "Receive your booking receipt and confirmation, with friendly support throughout." },
];

export const TESTIMONIALS = [
  { name: "Sarah M.", location: "Dundee \u2192 Edinburgh", rating: 5, text: "StreamVans moved our 3-bedroom house from Dundee to Edinburgh. Professional, punctual and affordable. Couldn't recommend them more highly." },
  { name: "James R.", location: "Perth", rating: 5, text: "Hired a Luton van with a driver for an office relocation. Everything arrived safely and the team was brilliant from start to finish." },
  { name: "Aisha K.", location: "Dundee", rating: 5, text: "Student move sorted in a couple of hours. Friendly driver, fair price and so easy to book online. Will use again next year!" },
  { name: "David L.", location: "Glasgow", rating: 5, text: "Used StreamVans for a car transport from an auction to Glasgow. Smooth pickup and delivery, kept me updated the whole way." },
  { name: "Emma T.", location: "Fife", rating: 5, text: "Self-drive transit van hire was spotless and ready on time. Transparent pricing and no nasty surprises on return." },
  { name: "Michael B.", location: "Aberdeen", rating: 5, text: "Reliable multi-drop deliveries for our small business. StreamVans has become our go-to logistics partner in Scotland." },
];

export const FLEET = [
  { name: "Small / Medium Car", image: IMAGES.whiteHatchback, ideal: ["Driving lessons", "Self-drive hire", "City driving"], specs: "Manual & automatic \u2022 economical" },
  { name: "Transit Van", image: IMAGES.transitVan, ideal: ["Furniture", "Business deliveries", "Small moves"], specs: "Up to ~1,000kg \u2022 medium loads" },
  { name: "Luton Van (Tail Lift)", image: IMAGES.lutonVan, ideal: ["House removals", "Large items", "Heavy loads"], specs: "Tail lift \u2022 large capacity" },
  { name: "Delivery Van", image: IMAGES.deliveryVan, ideal: ["Couriers", "Multi-drop", "Same-day"], specs: "Agile \u2022 quick deliveries" },
  { name: "Vehicle Transporter", image: IMAGES.carTransporter, ideal: ["Cars", "Auctions", "Dealer delivery"], specs: "Secure car transport" },
  { name: "Flatbed Recovery", image: IMAGES.flatbedTow, ideal: ["Breakdown transport", "Non-runners", "Recovery"], specs: "Safe vehicle recovery" },
];

// ---- Service detail pages (generic ServicePage renders from this) ----
export const SERVICES = [
  {
    slug: "removals",
    nav: "Removals",
    h1: "House & Office Removals in Dundee & Scotland",
    seoTitle: "Affordable House Removals in Dundee & Scotland | StreamVans Ltd",
    metaDescription: "Professional, insured house and office removals in Dundee and across Scotland & the UK. Local & long-distance moves, student moves and furniture transport from StreamVans Ltd.",
    image: IMAGES.houseRemoval,
    tagline: "Reliable, insured moves for homes, flats, offices and students.",
    intro: "From single-item moves to full house and office relocations, StreamVans provides careful, professional removals across Dundee, Scotland and the UK. Goods in Transit insurance up to \u00a310,000 is included on every job.",
    offerings: [
      { title: "House Removals", desc: "Full home moves with experienced movers and the right size van." },
      { title: "Flat Removals", desc: "Stairs, tight access and parking handled with care." },
      { title: "Office Removals", desc: "Minimal-downtime business relocations, evenings and weekends available." },
      { title: "Student Moves", desc: "Affordable, fast moves for university and college students." },
      { title: "Furniture Transport", desc: "Single items, marketplace pickups and large furniture delivered safely." },
    ],
    priceHint: "From \u00a335/hour",
  },
  {
    slug: "single-item",
    nav: "Single Item",
    h1: "Single Item & Furniture Delivery in Scotland & the UK",
    seoTitle: "Single Item Delivery & Furniture Transport | StreamVans Ltd",
    metaDescription: "Affordable single item and furniture delivery across Dundee, Scotland and the UK. Sofas, beds, appliances, marketplace and eBay pickups delivered safely by StreamVans Ltd.",
    image: IMAGES.moversLoading,
    tagline: "One item or a few \u2014 sofas, beds, appliances and marketplace buys delivered.",
    intro: "Need just one item moved? StreamVans handles single-item and small furniture deliveries quickly and affordably. Perfect for Facebook Marketplace, eBay, Gumtree and Argos pickups, appliance delivery and student items \u2014 with insured, professional drivers and live tracking.",
    offerings: [
      { title: "Furniture Delivery", desc: "Sofas, wardrobes, beds and tables moved with care." },
      { title: "Marketplace Pickups", desc: "Facebook Marketplace, eBay, Gumtree and Argos collections." },
      { title: "Appliance Delivery", desc: "Fridges, washing machines and white goods transported safely." },
      { title: "Single Item Moves", desc: "One-off items collected and delivered, often same-day." },
    ],
    priceHint: "From \u00a335 per single item",
  },
  {
    slug: "logistics",
    nav: "Business Logistics",
    h1: "Logistics & Courier Services in Scotland",
    seoTitle: "Professional Logistics & Delivery Services in Scotland | StreamVans Ltd",
    metaDescription: "Logistics, courier and multi-drop delivery services across Scotland and the UK. Same-day delivery, business contracts and dedicated driver & van from StreamVans Ltd, Dundee.",
    image: IMAGES.deliveryVan,
    tagline: "Fast, tracked and dependable deliveries for businesses and individuals.",
    intro: "StreamVans provides flexible logistics and courier solutions \u2014 from one-off urgent deliveries to ongoing business contracts. Cargo insurance up to \u00a315,000 per load and real-time updates keep your goods safe and on schedule.",
    offerings: [
      { title: "Multi-Drop Deliveries", desc: "Efficient scheduled routes for retail and e-commerce." },
      { title: "Business Contracts", desc: "Dedicated driver & van with discounts for 3+ month contracts." },
      { title: "Same-Day Delivery", desc: "Urgent point-to-point delivery across Scotland." },
      { title: "Courier Services", desc: "One-off man-and-van courier for parcels, pallets and bulky items." },
    ],
    priceHint: "From \u00a31.30/mile or \u00a3295/day dedicated",
  },
  {
    slug: "van-hire",
    nav: "Van Hire",
    h1: "Van Hire & Van Rental in Dundee & Scotland",
    seoTitle: "Van Hire & Van Rental Services in Dundee & Scotland | StreamVans Ltd",
    metaDescription: "Affordable self-drive van hire in Dundee and across Scotland. Transit and Luton van hire, short-term and long-term rental, or van with driver from StreamVans Ltd.",
    image: IMAGES.transitVan2,
    tagline: "Self-drive or with a driver \u2014 daily, weekly and monthly hire.",
    intro: "Hire a clean, well-maintained Transit or Luton van for as long as you need. Self-drive options include 200 miles/day on daily rentals and unlimited mileage on weekly and monthly hires, with optional excess waiver from \u00a312/day.",
    offerings: [
      { title: "Self-Drive Van Hire", desc: "Transit and Luton vans with simple licence & ID checks." },
      { title: "Van With Driver", desc: "Let our professional driver do the work for you." },
      { title: "Short-Term Hire", desc: "Daily and weekend hire for moves and one-off jobs." },
      { title: "Long-Term Hire", desc: "Weekly and monthly rates with unlimited mileage." },
    ],
    priceHint: "From \u00a374/day (Transit) \u2022 \u00a3101/day (Luton)",
  },
  {
    slug: "driving-school",
    nav: "Driving School Cars",
    h1: "Manual & Automatic Driving School Car Rental",
    seoTitle: "Manual & Automatic Driving School Car Rental | StreamVans Ltd",
    metaDescription: "Driving school car rental in Scotland \u2014 manual and automatic lesson cars, dual-control vehicles for instructors and driving test car hire from StreamVans Ltd.",
    image: IMAGES.drivingSchool,
    tagline: "Lesson cars for instructors and learners \u2014 manual & automatic.",
    intro: "StreamVans offers well-maintained manual and automatic cars for driving instructors, learner drivers and driving tests. Dual-control options are available for approved instructors.",
    offerings: [
      { title: "Automatic Lesson Car Rental", desc: "Ideal for automatic learners and instructors." },
      { title: "Manual Lesson Car Rental", desc: "Reliable manual cars for lessons and practice." },
      { title: "Instructor Vehicle Rental", desc: "Dual-control vehicles for approved driving instructors." },
      { title: "Driving Test Car Hire", desc: "Hire a familiar car for your practical driving test." },
    ],
    priceHint: "From \u00a340/day (manual) \u2022 \u00a350/day (automatic)",
  },
  {
    slug: "vehicle-transport",
    nav: "Vehicle Transport",
    h1: "Vehicle Transportation Across Scotland & the UK",
    seoTitle: "Vehicle Transportation Services Across Scotland & UK | StreamVans Ltd",
    metaDescription: "Car transport and vehicle transportation across Scotland and the UK. Auction collection, dealer delivery and breakdown recovery transport from StreamVans Ltd, Dundee.",
    image: IMAGES.carTransporter,
    tagline: "Secure car transport, auction collection and dealer delivery.",
    intro: "StreamVans transports cars and light vehicles safely across Scotland and the UK. Whether it's an auction purchase, dealer delivery or a non-runner needing recovery, we collect and deliver with care.",
    offerings: [
      { title: "Car Transportation", desc: "Door-to-door car transport, fully insured." },
      { title: "Auction Collection", desc: "We collect your auction wins and deliver to your door." },
      { title: "Dealer Delivery", desc: "Reliable vehicle delivery for dealerships and traders." },
      { title: "Breakdown Recovery Transport", desc: "Flatbed transport for non-runners and recovery." },
    ],
    priceHint: "From \u00a31.40/mile \u2022 nationwide",
  },
];

export const findService = (slug) => SERVICES.find((s) => s.slug === slug);

// ---- Service areas ----
export const AREA_PAGES = [
  { slug: "dundee", name: "Dundee", blurb: "Our home base \u2014 fast, affordable removals, van hire, logistics and vehicle transport right across Dundee and the surrounding area." },
  { slug: "perth", name: "Perth", blurb: "Removals, van hire and logistics across Perth & Perthshire, with quick response times from nearby Dundee." },
  { slug: "angus", name: "Angus", blurb: "Serving Arbroath, Forfar, Montrose, Carnoustie and all of Angus with reliable transport solutions." },
  { slug: "fife", name: "Fife", blurb: "House removals, student moves and van hire across Fife including St Andrews, Dunfermline and Kirkcaldy." },
  { slug: "edinburgh", name: "Edinburgh", blurb: "Professional removals and logistics to and from Edinburgh \u2014 a popular long-distance route from Dundee." },
  { slug: "glasgow", name: "Glasgow", blurb: "Removals, vehicle transport and deliveries across Glasgow and the west of Scotland." },
  { slug: "aberdeen", name: "Aberdeen", blurb: "Reliable removals, van hire and logistics covering Aberdeen and the north-east." },
  { slug: "stirling", name: "Stirling", blurb: "Removals, van hire and vehicle transport across Stirling and central Scotland, with fast response from Dundee." },
  { slug: "inverness", name: "Inverness", blurb: "Long-distance removals, logistics and vehicle transport to and from Inverness and the Highlands." },
  { slug: "falkirk", name: "Falkirk", blurb: "House removals, deliveries and van hire across Falkirk, Grangemouth and the Forth Valley." },
  { slug: "kirkcaldy", name: "Kirkcaldy", blurb: "Removals, student moves and single-item deliveries across Kirkcaldy and central Fife." },
  { slug: "st-andrews", name: "St Andrews", blurb: "Student moves, golf-season deliveries and home removals across St Andrews and the Fife coast." },
  { slug: "manchester", name: "Manchester", blurb: "Long-distance removals and student moves to and from Manchester and the north-west." },
  { slug: "birmingham", name: "Birmingham", blurb: "Home removals, student moves and deliveries across Birmingham and the West Midlands." },
  { slug: "london", name: "London", blurb: "Scotland-to-London long-distance removals with ULEZ-compliant, fully insured crews." },
  { slug: "glasgow-student-removals", name: "Glasgow Student Removals", blurb: "Affordable 1/2/3-man student moves across Glasgow's university belt." },
  { slug: "dundee-student-removals", name: "Dundee Student Removals", blurb: "Cheap, fast student removals for Dundee & Abertay students." },
  { slug: "scotland-to-england-removals", name: "Scotland \u2192 England Removals", blurb: "Fixed per-mile long-distance removals between Scotland and England." },
];

export const findArea = (slug) => AREA_PAGES.find((a) => a.slug === slug);

// ---- Legal documents ----
export const LEGAL_DOCS = [
  {
    slug: "privacy",
    title: "Privacy Policy",
    metaDescription: "Privacy Policy for StreamVans Ltd \u2014 how we collect, use and protect your booking and personal data.",
    sections: [
      { heading: "What we collect", body: "StreamVans Ltd collects your contact details, booking information, payment status, job notes and agreement records to manage bookings, safety, payment, customer service and legal obligations." },
      { heading: "How we use it", body: "We use your data only to provide and improve our services, process payments, communicate about your booking and meet legal requirements." },
      { heading: "Sharing", body: "Data is stored securely and only shared with drivers, payment providers (e.g. Stripe), insurers or legal authorities where strictly necessary." },
      { heading: "Your rights", body: "You can request access to, correction of, or deletion of your personal data by contacting info@streamvans.com." },
    ],
  },
  {
    slug: "cookies",
    title: "Cookie Policy",
    metaDescription: "Cookie Policy for StreamVans Ltd \u2014 how our website uses cookies and similar technologies.",
    sections: [
      { heading: "Use of cookies", body: "Our website uses essential cookies to function correctly and may use analytics cookies to understand how visitors use the site so we can improve it." },
      { heading: "Managing cookies", body: "You can control or delete cookies through your browser settings. Disabling essential cookies may affect site functionality." },
    ],
  },
  {
    slug: "terms",
    title: "Terms & Conditions",
    metaDescription: "Terms & Conditions for StreamVans Ltd removals, logistics, van hire and vehicle transport services.",
    sections: [
      { heading: "Bookings", body: "All bookings are subject to availability, accurate customer information, payment confirmation, access conditions, parking availability and service suitability." },
      { heading: "Refusal & rescheduling", body: "StreamVans Ltd may refuse or reschedule jobs where safety, legality, vehicle capacity or access conditions are unsuitable." },
      { heading: "Vehicle rental", body: "Self-drive rentals require valid licence checks, ID verification and acceptance of insurance terms. Customers are responsible for fines, fuel, damage, mileage excess, congestion/ULEZ/tolls and late returns." },
      { heading: "Insurance", body: "Goods in Transit cover up to \u00a310,000 (removals), Cargo cover up to \u00a315,000 per load (logistics) and Public Liability \u00a35 million are included where stated." },
    ],
  },
  {
    slug: "cancellation",
    title: "Cancellation Policy",
    metaDescription: "Cancellation and refund policy for StreamVans Ltd bookings.",
    sections: [
      { heading: "Notice", body: "Please give as much notice as possible. Free date changes are subject to availability." },
      { heading: "Charges", body: "Cancellation charges may apply within 48 hours of the booking. No-show or incorrect details may be chargeable." },
      { heading: "Refunds", body: "Deposit and refund rules are confirmed at the time of booking. Contact info@streamvans.com to discuss any cancellation." },
    ],
  },
  {
    slug: "refund-policy",
    title: "Refund Policy",
    metaDescription: "Refund Policy for StreamVans Ltd \u2014 how refunds work for bookings, deposits and marketplace escrow jobs.",
    sections: [
      { heading: "Eligibility", body: "Refunds are considered where a job is cancelled before completion, a service is not delivered as agreed, or a duplicate or incorrect payment is taken." },
      { heading: "Marketplace escrow", body: "For marketplace jobs, customer funds are held securely until completion. If a job is cancelled before the driver completes it, the held amount (less any non-refundable processing fees) is returned." },
      { heading: "Processing time", body: "Approved refunds are returned to the original payment method, typically within 5\u201310 business days depending on your bank or card provider." },
      { heading: "How to request", body: "Email info@streamvans.com with your booking or job reference and reason. Our team will review and respond promptly." },
    ],
  },
  {
    slug: "driver-terms",
    title: "Driver & Partner Terms",
    metaDescription: "Driver and transport partner terms for the StreamVans Ltd marketplace \u2014 verification, conduct, payments and commission.",
    sections: [
      { heading: "Verification", body: "Drivers and transport partners must provide valid identity, licence, insurance and vehicle documents. StreamVans verifies these before allowing bidding on jobs." },
      { heading: "Conduct", body: "Partners must complete accepted jobs professionally, on time and with appropriate insurance and care for customer goods." },
      { heading: "Commission & payouts", body: "StreamVans charges a 5% commission on completed jobs. Driver earnings (95%) are released after successful completion and customer confirmation." },
      { heading: "Suspension", body: "Accounts may be suspended for fraud, repeated cancellations, unsafe practices, or failure to maintain valid documents and insurance." },
    ],
  },
  {
    slug: "customer-protection",
    title: "Customer Protection & Escrow Policy",
    metaDescription: "How StreamVans Ltd protects customers with secure escrow payments, verified drivers and dispute support.",
    sections: [
      { heading: "Secure escrow", body: "Customer payments for marketplace jobs are held securely by StreamVans and only released to the driver once the job is completed and confirmed." },
      { heading: "Verified providers", body: "Only drivers who have passed identity, insurance and document verification can bid for and complete jobs." },
      { heading: "Contact privacy", body: "Full addresses and contact details are protected until a deposit is paid, protecting both customers and drivers." },
      { heading: "Dispute support", body: "If something goes wrong, raise a dispute from your job page and our team will mediate fairly before any funds are released." },
    ],
  },
  {
    slug: "insurance-liability",
    title: "Insurance & Liability",
    metaDescription: "Insurance and liability information for StreamVans Ltd transport, removals and vehicle delivery services.",
    sections: [
      { heading: "Cover provided", body: "Goods in Transit cover up to \u00a310,000 (removals), Cargo cover up to \u00a315,000 per load (logistics) and Public Liability up to \u00a35 million apply where stated for StreamVans-operated jobs." },
      { heading: "Marketplace partners", body: "Independent transport partners carry their own valid insurance, which is verified before they can take jobs. Cover levels may vary by partner." },
      { heading: "Limitations", body: "Cover excludes inherently fragile, perishable, hazardous or improperly packed items, and pre-existing damage. High-value items should be declared in advance." },
      { heading: "Claims", body: "Report any loss or damage in writing to info@streamvans.com within 7 days, with photos and your booking or job reference." },
    ],
  },
  {
    slug: "complaints",
    title: "Complaints Procedure",
    metaDescription: "How to raise a complaint with StreamVans Ltd and how we handle and resolve it.",
    sections: [
      { heading: "Raising a complaint", body: "Email info@streamvans.com or call 01382 699 500 with your booking or job reference and a description of the issue." },
      { heading: "Acknowledgement", body: "We aim to acknowledge complaints within 2 business days and to provide a full response within 10 business days." },
      { heading: "Resolution", body: "We will investigate fairly, keep you updated, and where appropriate offer a remedy such as a re-service, partial refund or compensation." },
    ],
  },
  {
    slug: "accessibility",
    title: "Accessibility Statement",
    metaDescription: "StreamVans Ltd is committed to making our website and services accessible to everyone.",
    sections: [
      { heading: "Our commitment", body: "We aim to meet WCAG 2.1 AA guidance, using clear layouts, readable text, keyboard navigation and sufficient colour contrast across the StreamVans website." },
      { heading: "Need help?", body: "If you have difficulty using any part of our site or booking a service, contact info@streamvans.com or call 01382 699 500 and we will assist you directly." },
      { heading: "Feedback", body: "We welcome feedback on accessibility so we can keep improving the experience for all customers." },
    ],
  },
  {
    slug: "modern-slavery",
    title: "Modern Slavery Statement",
    metaDescription: "StreamVans Ltd modern slavery and anti-human-trafficking statement.",
    sections: [
      { heading: "Our position", body: "StreamVans Ltd has a zero-tolerance approach to modern slavery and human trafficking in our operations and supply chain." },
      { heading: "Partners & drivers", body: "We verify the right to work and identity of drivers and partners, and expect all parties to comply with relevant employment and anti-slavery laws." },
      { heading: "Reporting", body: "Any concerns about modern slavery can be reported in confidence to info@streamvans.com." },
    ],
  },
];

export const findLegal = (slug) => LEGAL_DOCS.find((d) => d.slug === slug);

export const BUSINESS_SECTORS = [
  "Retailers", "E-commerce", "Construction Companies", "Property Companies", "Driving Schools", "Dealerships",
];

// ============================================================
// MARKETPLACE redesign content
// ============================================================
export const MARKETPLACE_IMAGES = {
  driver: "https://images.unsplash.com/photo-1473655587843-eda8944061e8?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxNzV8MHwxfHNlYXJjaHwxfHxkZWxpdmVyeSUyMHZhbiUyMHNtaWxpbmclMjBkcml2ZXJ8ZW58MHx8fHwxNzgxMzkxMjkzfDA&ixlib=rb-4.1.0&q=85",
  logistics: "https://images.unsplash.com/photo-1565793298595-6a879b1d9492?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1Mjh8MHwxfHNlYXJjaHwxfHxsb2dpc3RpY3MlMjBmbGVldHxlbnwwfHx8fDE3ODEzOTEyOTN8MA&ixlib=rb-4.1.0&q=85",
  customer: "https://images.pexels.com/photos/4554242/pexels-photo-4554242.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
  road: "https://images.unsplash.com/photo-1695222833131-54ee679ae8e5?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1Mjh8MHwxfHNlYXJjaHwyfHxsb2dpc3RpY3MlMjBmbGVldHxlbnwwfHx8fDE3ODEzOTEyOTN8MA&ixlib=rb-4.1.0&q=85",
};

export const TRUST_BAR = [
  "Verified Drivers", "Secure Payments", "Nationwide Coverage",
  "Insured Transport Partners", "Live Tracking", "Customer Protection",
];

// Homepage marketplace services (8 icon cards). `to` maps to existing routes.
export const MARKETPLACE_SERVICES = [
  { title: "Removals", icon: "Truck", desc: "Home & office removals with verified, insured movers.", to: "/removals" },
  { title: "Single Item Delivery", icon: "Home", desc: "Sofas, beds, appliances & marketplace pickups, delivered safely.", to: "/single-item" },
  { title: "Logistics Deliveries", icon: "PackageCheck", desc: "Same-day, multi-drop and courier deliveries UK-wide.", to: "/logistics" },
  { title: "Vehicle Transport", icon: "CarFront", desc: "Car transport, auction collection & dealer delivery.", to: "/vehicle-transport" },
  { title: "Van Hire", icon: "Caravan", desc: "Self-drive or with-driver Transit & Luton van hire.", to: "/van-hire" },
  { title: "Driving School Vehicles", icon: "GraduationCap", desc: "Manual & automatic lesson and dual-control cars.", to: "/driving-school" },
  { title: "Business Logistics", icon: "Building2", desc: "Contract logistics & dedicated fleet for businesses.", to: "/business" },
  { title: "Construction Deliveries", icon: "HardHat", desc: "Materials, plant and site deliveries on schedule.", to: "/business" },
];

export const HOW_CUSTOMER = [
  "Post your job", "Receive competitive quotes", "Choose your preferred transporter",
  "Pay securely", "Track your job", "Leave a review",
];
export const HOW_DRIVER = [
  "Register for free", "Upload your documents", "Get verified",
  "Bid for jobs", "Complete the work", "Get paid",
];

export const COMPARISON = [
  { feature: "Multiple Quotes", streamvans: true, traditional: false },
  { feature: "Verified Drivers", streamvans: true, traditional: "varies" },
  { feature: "Secure Deposits (Escrow)", streamvans: true, traditional: false },
  { feature: "Nationwide Network", streamvans: true, traditional: "limited" },
  { feature: "Driver Ratings", streamvans: true, traditional: false },
  { feature: "Online Booking", streamvans: true, traditional: "limited" },
];

export const DRIVER_BENEFITS = [
  { icon: "BadgeCheck", title: "Free registration", desc: "Join the network at no cost — no sign-up fees." },
  { icon: "Ban", title: "No monthly fees", desc: "Keep more of what you earn. No subscriptions required." },
  { icon: "Briefcase", title: "Access to jobs", desc: "Bid on a steady stream of customer jobs near you." },
  { icon: "CalendarCheck", title: "Weekly payouts", desc: "Reliable payments released after each completed job." },
  { icon: "MapPinned", title: "Nationwide opportunities", desc: "Work local or long-distance, right across the UK." },
];

export const BUSINESS_SOLUTIONS = [
  "Multi-drop deliveries", "Last-mile delivery", "Contract logistics",
  "Fleet support", "Retail distribution", "Construction logistics",
];

export const REVENUE_MODEL = {
  customers: {
    title: "For Customers",
    icon: "Users",
    items: [
      { title: "Instant booking", desc: "Post a job and get matched with verified transport providers in minutes." },
      { title: "Competitive bids", desc: "Compare multiple quotes side by side and choose the best value." },
      { title: "Secure payments", desc: "Funds are held safely in escrow and only released on completion." },
    ],
  },
  drivers: {
    title: "For Drivers",
    icon: "Truck",
    items: [
      { title: "Free registration", desc: "Join the partner network with zero sign-up cost." },
      { title: "Job opportunities", desc: "Bid on a constant flow of customer jobs nationwide." },
      { title: "Performance ratings", desc: "Build your reputation with reviews and earn higher-tier badges." },
    ],
  },
  revenue: {
    title: "StreamVans Revenue",
    icon: "PoundSterling",
    items: [
      { title: "5% commission", desc: "A simple 5% commission on completed jobs — only when drivers earn." },
      { title: "Premium listings", desc: "Optional featured placement so drivers win more high-value jobs." },
      { title: "Business accounts", desc: "Invoiced corporate accounts and contract logistics for companies." },
      { title: "Driver subscriptions", desc: "Optional premium driver memberships (coming soon)." },
    ],
  },
};

