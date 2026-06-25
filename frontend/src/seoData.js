// Unique local SEO content per area + per-service FAQs + business/investor data.

// ---- Rich, unique content for key area pages (keyed by AREA_PAGES slug) ----
export const AREA_DETAILS = {
  dundee: {
    intro: "Dundee is our home city, so we know every street from the Waterfront to Broughty Ferry. We handle student moves around the University of Dundee and Abertay, flat moves in the West End and city-centre new-builds, and deliveries across Lochee, Stobswell and Menzieshill.",
    universities: ["University of Dundee", "Abertay University", "Dundee & Angus College"],
    neighbourhoods: ["West End", "Broughty Ferry", "Stobswell", "Lochee", "City Centre / Waterfront", "Menzieshill"],
    access: "Tight tenement stairwells in the West End and Stobswell are common — tell us the floor and we'll bring the right crew. City-centre loading bays and Waterfront permit zones are no problem with advance notice.",
    routes: ["Dundee ↔ Perth", "Dundee ↔ Aberdeen", "Dundee ↔ Edinburgh", "Dundee ↔ St Andrews"],
  },
  aberdeen: {
    intro: "From the granite tenements of the city centre to family homes in Cults, Bridge of Don and Dyce, we cover the whole of Aberdeen and the north-east. We're well used to oil-and-gas relocations and student moves at RGU and the University of Aberdeen.",
    universities: ["University of Aberdeen", "Robert Gordon University (RGU)", "North East Scotland College"],
    neighbourhoods: ["City Centre", "Cults", "Bridge of Don", "Dyce", "Old Aberdeen", "Mannofield"],
    access: "Granite-tenement stairs and controlled-parking zones around Old Aberdeen and the university need planning — we sort loading permits and stair access ahead of time.",
    routes: ["Aberdeen ↔ Dundee", "Aberdeen ↔ Inverness", "Aberdeen ↔ Edinburgh", "Aberdeen ↔ Perth"],
  },
  edinburgh: {
    intro: "Edinburgh moves come with their own challenges — New Town stair flats, tenements in Marchmont and Leith, and tight Old Town access. We handle student moves at Edinburgh University and Napier, festival-season logistics and home removals across the capital.",
    universities: ["University of Edinburgh", "Edinburgh Napier University", "Heriot-Watt University"],
    neighbourhoods: ["New Town", "Leith", "Marchmont", "Morningside", "Old Town", "Stockbridge"],
    access: "Controlled-parking zones cover most central streets — we arrange suspension/permits where needed. Many Marchmont and New Town flats are 2nd–4th floor with no lift, so let us know the floor for the right crew size.",
    routes: ["Edinburgh ↔ Glasgow", "Edinburgh ↔ Dundee", "Edinburgh ↔ Aberdeen", "Edinburgh ↔ London"],
  },
  perth: {
    intro: "Perth and the surrounding Perthshire villages are a short hop from our Dundee base, so we offer fast, affordable removals and deliveries. We cover the city centre, Scone, Bridgend and Craigie, plus rural moves out to Crieff and Blairgowrie.",
    universities: ["UHI Perth (Perth College)"],
    neighbourhoods: ["City Centre", "Scone", "Bridgend", "Craigie", "Letham", "Tulloch"],
    access: "Perth city-centre streets have loading restrictions during the day — we plan timed access. Rural Perthshire moves are straightforward with our Luton vans.",
    routes: ["Perth ↔ Dundee", "Perth ↔ Stirling", "Perth ↔ Edinburgh", "Perth ↔ Inverness"],
  },
  fife: {
    intro: "We cover the Kingdom of Fife end to end — Kirkcaldy, Glenrothes, Dunfermline, Cupar and the East Neuk. Whether it's a student move near the coast or a family home in Dunfermline, we know the local routes and bridges.",
    universities: ["University of St Andrews (nearby)", "Fife College"],
    neighbourhoods: ["Kirkcaldy", "Glenrothes", "Dunfermline", "Cupar", "Glenrothes", "St Andrews"],
    access: "Coastal East Neuk villages have narrow lanes — our smaller Transit vans handle these where a Luton can't. Forth/Tay bridge tolls don't apply but we plan around peak crossing traffic.",
    routes: ["Fife ↔ Edinburgh (Forth crossing)", "Fife ↔ Dundee (Tay crossing)", "Fife ↔ Perth", "Fife ↔ St Andrews"],
  },
  "st-andrews": {
    intro: "St Andrews is dominated by the University of St Andrews, so term-time student moves are our bread and butter — halls, HMOs and shared flats around Market Street and North Street. We also handle golf-season deliveries and home moves in the town and surrounding Fife coast.",
    universities: ["University of St Andrews"],
    neighbourhoods: ["Town Centre (Market St / North St)", "Hepburn Gardens", "Lamond Drive", "Largo Road"],
    access: "Medieval town-centre streets are pedestrianised or tightly restricted — we arrange timed loading and use smaller vans for the cobbled lanes. Student-halls move days get busy, so book early.",
    routes: ["St Andrews ↔ Dundee", "St Andrews ↔ Edinburgh", "St Andrews ↔ Glasgow", "St Andrews ↔ Leuchars station"],
  },
  stirling: {
    intro: "Central Scotland's gateway — we cover Stirling city, the University of Stirling, Bridge of Allan and Dunblane. Handy for moves heading in any direction thanks to Stirling's motorway links.",
    universities: ["University of Stirling", "Forth Valley College"],
    neighbourhoods: ["City Centre", "Bridge of Allan", "Dunblane", "Raploch", "Cambusbarron"],
    access: "The old town around the castle has steep, narrow streets — we plan crew and van size accordingly. University-of-Stirling halls move days are busy in September.",
    routes: ["Stirling ↔ Glasgow", "Stirling ↔ Edinburgh", "Stirling ↔ Perth", "Stirling ↔ Dundee"],
  },
  angus: {
    intro: "Angus is right on our doorstep, so we cover Arbroath, Forfar, Montrose, Carnoustie, Brechin and Kirriemuir with fast, affordable removals, deliveries and van hire straight from our Dundee base.",
    universities: [],
    neighbourhoods: ["Arbroath", "Forfar", "Montrose", "Carnoustie", "Brechin", "Kirriemuir"],
    access: "Many Angus moves are between towns and rural properties — our Luton vans handle larger homes while Transit vans suit narrow farm tracks and coastal lanes. We plan around harbour and high-street loading restrictions in Arbroath and Montrose.",
    routes: ["Angus ↔ Dundee", "Angus ↔ Aberdeen", "Angus ↔ Perth", "Arbroath ↔ Montrose"],
  },
  glasgow: {
    intro: "We cover Glasgow and the west of Scotland end to end — from West End tenements and Southside flats to city-centre new-builds and family homes in the suburbs. Removals, vehicle transport, single-item delivery and van hire are all available.",
    universities: ["University of Glasgow", "University of Strathclyde", "Glasgow Caledonian University"],
    neighbourhoods: ["West End / Hillhead", "Southside / Shawlands", "City Centre / Merchant City", "Partick", "Dennistoun", "Finnieston"],
    access: "Glasgow tenements are typically 1st–3rd floor with no lift — tell us the floor and we'll bring the right crew. The city-centre Low Emission Zone applies and our vehicles are compliant; we also arrange loading bays where street parking is restricted.",
    routes: ["Glasgow ↔ Edinburgh", "Glasgow ↔ Stirling", "Glasgow ↔ Dundee", "Glasgow ↔ Aberdeen"],
  },
  inverness: {
    intro: "Inverness and the Highlands are a regular long-distance route for us. We handle home removals, single-item deliveries, vehicle transport and business logistics to and from Inverness, Nairn, Dingwall and the wider Highland region.",
    universities: ["University of the Highlands and Islands (UHI Inverness)"],
    neighbourhoods: ["City Centre", "Crown", "Hilton", "Culloden", "Nairn", "Dingwall"],
    access: "Highland moves are planned around distance and delivery windows — we confirm timings in advance and use the right van size for rural single-track access. Very long routes may be scheduled across a full day for safety.",
    routes: ["Inverness ↔ Aberdeen", "Inverness ↔ Perth", "Inverness ↔ Dundee", "Inverness ↔ Edinburgh"],
  },
  falkirk: {
    intro: "Falkirk sits in the heart of the Forth Valley, so we cover the town along with Grangemouth, Larbert, Stenhousemuir and Bonnybridge for removals, deliveries and van hire — with quick motorway links in every direction.",
    universities: ["Forth Valley College"],
    neighbourhoods: ["Falkirk Town Centre", "Grangemouth", "Larbert", "Stenhousemuir", "Bonnybridge", "Camelon"],
    access: "Forth Valley moves benefit from excellent M9 and M876 links. We plan around industrial-estate access in Grangemouth and town-centre loading restrictions in Falkirk.",
    routes: ["Falkirk ↔ Stirling", "Falkirk ↔ Glasgow", "Falkirk ↔ Edinburgh", "Falkirk ↔ Dundee"],
  },
  kirkcaldy: {
    intro: "Kirkcaldy and central Fife are well covered from our Dundee base — we handle home removals, student moves, single-item deliveries and van hire across the Lang Toun, Glenrothes, Kinghorn and Burntisland.",
    universities: ["Fife College"],
    neighbourhoods: ["Kirkcaldy Town Centre", "Glenrothes", "Kinghorn", "Burntisland", "Dysart", "Linktown"],
    access: "Coastal Fife streets around Kinghorn and Burntisland can be narrow — our smaller Transit vans handle these easily. We plan around Esplanade and high-street loading times in Kirkcaldy.",
    routes: ["Kirkcaldy ↔ Edinburgh (Forth crossing)", "Kirkcaldy ↔ Dundee", "Kirkcaldy ↔ Glenrothes", "Kirkcaldy ↔ Perth"],
  },
  manchester: {
    intro: "Our long-distance crews regularly run to Manchester for Scotland↔England moves and student relocations. We cover the city centre, Fallowfield, Didsbury and Salford, with experience of the busy university corridor.",
    universities: ["University of Manchester", "Manchester Metropolitan University", "University of Salford"],
    neighbourhoods: ["City Centre / Northern Quarter", "Fallowfield", "Didsbury", "Salford", "Chorlton"],
    access: "City-centre apartment blocks need lift bookings and loading-bay slots — we arrange these in advance. Fallowfield's student streets get congested on move weekends.",
    routes: ["Manchester ↔ Glasgow", "Manchester ↔ Edinburgh", "Manchester ↔ Dundee", "Manchester ↔ London"],
  },
  birmingham: {
    intro: "Birmingham is a regular stop on our England runs. We handle home removals, student moves and business deliveries across the city centre, Selly Oak, Edgbaston and the wider West Midlands.",
    universities: ["University of Birmingham", "Aston University", "Birmingham City University"],
    neighbourhoods: ["City Centre", "Selly Oak", "Edgbaston", "Harborne", "Moseley"],
    access: "Selly Oak's student-house streets are tight and busy at term changeover — early booking secures the right slot. City-centre high-rises need lift and bay reservations.",
    routes: ["Birmingham ↔ Glasgow", "Birmingham ↔ Edinburgh", "Birmingham ↔ Manchester", "Birmingham ↔ London"],
  },
  london: {
    intro: "We run regular long-distance moves between Scotland and London. From a single item to a full home, our crews handle ULEZ-compliant access, congestion-charge zones and tight London parking with proper planning.",
    universities: ["UCL", "King's College London", "Imperial College", "Queen Mary University of London"],
    neighbourhoods: ["Central (Zones 1–2)", "Shoreditch / Hackney", "Clapham", "Camden", "Greenwich"],
    access: "We factor in the Congestion Charge and ULEZ, and arrange parking suspensions or loading bays where street parking is impossible. Many flats are walk-ups — tell us the floor and lift availability.",
    routes: ["London ↔ Edinburgh", "London ↔ Glasgow", "London ↔ Dundee", "London ↔ Manchester"],
  },
  "glasgow-student-removals": {
    label: "Glasgow Student Removals",
    intro: "Affordable student moves across Glasgow's university belt — University of Glasgow, Strathclyde, GCU and Caledonian. We move single rooms, shared flats and halls in the West End, Hillhead, Partick and the city centre, with flexible 1-man, 2-man or 3-man options to fit a student budget.",
    universities: ["University of Glasgow", "University of Strathclyde", "Glasgow Caledonian University", "City of Glasgow College"],
    neighbourhoods: ["West End / Hillhead", "Partick", "Dennistoun", "Finnieston", "City Centre"],
    access: "West End tenements are typically 1st–3rd floor with no lift — our crews are used to the stairs. September move weekends book up fast, so reserve early.",
    routes: ["Glasgow ↔ Edinburgh", "Glasgow ↔ Stirling", "Glasgow ↔ Dundee", "Glasgow ↔ Aberdeen"],
  },
  "dundee-student-removals": {
    label: "Dundee Student Removals",
    intro: "Budget-friendly student removals for University of Dundee and Abertay students. From halls at West Park to shared flats in the West End and Stobswell, we move single items or whole flats with 1, 2 or 3 men — and we're local, so call-out is fast and cheap.",
    universities: ["University of Dundee", "Abertay University", "Dundee & Angus College"],
    neighbourhoods: ["West End", "Stobswell", "Hawkhill", "Perth Road", "City Centre"],
    access: "Tenement stairs around Hawkhill and Perth Road are common — tell us the floor. End-of-term move days (June and September) are busy, so book ahead.",
    routes: ["Dundee ↔ Edinburgh", "Dundee ↔ Glasgow", "Dundee ↔ Aberdeen", "Dundee ↔ St Andrews"],
  },
  "scotland-to-england-removals": {
    label: "Scotland to England Removals",
    intro: "Specialist long-distance removals between Scotland and England. Whether you're relocating from Dundee, Edinburgh, Glasgow or Aberdeen to London, Manchester, Birmingham, Leeds or anywhere in England, we offer fixed per-mile pricing, full insurance and experienced long-haul crews — with optional loading/offloading labour.",
    universities: [],
    neighbourhoods: ["From: Dundee, Edinburgh, Glasgow, Aberdeen, Perth", "To: London, Manchester, Birmingham, Leeds, Liverpool, Bristol"],
    access: "Long-distance moves are planned around delivery windows, ULEZ/Congestion zones in big cities, and overnight logistics for very long routes. We confirm timings before the move.",
    routes: ["Scotland ↔ London", "Scotland ↔ Manchester", "Scotland ↔ Birmingham", "Scotland ↔ Leeds"],
  },
};

// Extra area pages to append to AREA_PAGES (the existing 11 stay as-is).
export const EXTRA_AREAS = [
  { slug: "st-andrews", name: "St Andrews", blurb: "Student moves, golf-season deliveries and home removals across St Andrews and the Fife coast." },
  { slug: "manchester", name: "Manchester", blurb: "Long-distance removals and student moves to and from Manchester and the north-west." },
  { slug: "birmingham", name: "Birmingham", blurb: "Home removals, student moves and deliveries across Birmingham and the West Midlands." },
  { slug: "london", name: "London", blurb: "Scotland-to-London long-distance removals with ULEZ-compliant, fully insured crews." },
  { slug: "glasgow-student-removals", name: "Glasgow Student Removals", blurb: "Affordable 1/2/3-man student moves across Glasgow's university belt." },
  { slug: "dundee-student-removals", name: "Dundee Student Removals", blurb: "Cheap, fast student removals for Dundee & Abertay students." },
  { slug: "scotland-to-england-removals", name: "Scotland → England Removals", blurb: "Fixed per-mile long-distance removals between Scotland and England." },
];

// ---- Per-service FAQs (rendered on each service page + FAQ JSON-LD) ----
const GENERAL = [
  { q: "Do I need to pay a deposit?", a: "Yes — a 30% deposit secures your vehicle, driver and time slot. Your booking isn't fully confirmed until the deposit is paid, and we may allocate resources to other confirmed jobs if it isn't." },
  { q: "Is my item insured?", a: "Yes. We carry Goods in Transit and Public Liability cover; marketplace partners carry their own verified insurance. High-value items should be declared in advance." },
  { q: "Can I cancel?", a: "Yes — cancellation fees apply according to our Refund Policy depending on how close to the booking you cancel. Contact us as early as possible." },
  { q: "Can I book same day?", a: "Often yes, subject to availability. Call us or request an instant quote and we'll confirm the earliest slot." },
  { q: "What happens if the driver is late?", a: "We keep you updated with live tracking. If a driver is significantly delayed we'll rearrange or, where appropriate, offer a partial refund per our policy." },
];

export const SERVICE_FAQS = {
  removals: [
    { q: "Do you dismantle beds and wardrobes?", a: "Yes — our 2-man and 3-man crews can dismantle and reassemble beds, wardrobes and flat-pack furniture. Just let us know when booking." },
    { q: "Can I choose 1 man, 2 men, or 3 men?", a: "Absolutely. Pick 1 Man + Transit Van for small jobs, 2 Men + Large Van for flats, or 3 Men + Luton Van for larger homes and heavy loads." },
    { q: "Do you provide packing?", a: "We offer packing materials and an optional packing service. Ask for it when you request your quote." },
    ...GENERAL,
  ],
  "single-item": [
    { q: "Do you move fridges and freezers?", a: "Yes — we move fridges, freezers, washing machines and other appliances. Please defrost and secure doors before collection." },
    { q: "Can you collect from Facebook Marketplace or eBay?", a: "Yes — that's one of our most popular single-item services. Send us the pickup and drop-off and we'll handle it." },
    ...GENERAL,
  ],
  "vehicle-transport": [
    { q: "Can I transport a non-running car?", a: "Yes — let us know it's a non-runner so we send a transporter with a winch. Additional handling may apply." },
    { q: "Is my vehicle insured during transport?", a: "Yes, vehicles are covered in transit. We record condition at collection and delivery." },
    ...GENERAL,
  ],
  "van-hire": [
    { q: "Do I need my own insurance?", a: "Self-drive hire includes standard cover with an excess; you can reduce the excess with our optional waiver. A valid licence and ID are required." },
    { q: "Can I add extra mileage?", a: "Yes — extra miles can be added to your hire at a fixed per-mile rate shown at checkout." },
    ...GENERAL,
  ],
  "driving-school": [
    { q: "Are the cars dual-controlled?", a: "Driving-school vehicles are available in manual and automatic; specify your needs and we'll match the right car." },
    { q: "Can I rent weekly or monthly?", a: "Yes — daily, weekly and monthly rates are available, with reduced weekly/monthly pricing." },
    ...GENERAL,
  ],
  logistics: [
    { q: "Do you handle multi-drop deliveries?", a: "Yes — we run multi-drop routes for businesses, with per-drop pricing and proof of delivery." },
    { q: "Can you do regular contract runs?", a: "Yes — see our Business Contracts page for recurring and account-based logistics." },
    ...GENERAL,
  ],
};

export const getServiceFaqs = (slug) => SERVICE_FAQS[slug] || GENERAL;

// ---- Business Contracts sectors ----
export const BUSINESS_SECTORS = [
  { name: "Estate Agents", desc: "Keys, viewings collateral and house-clearance moves on demand.", icon: "Home" },
  { name: "Letting Agents", desc: "Tenant move-ins/outs, furniture swaps and end-of-tenancy clearances.", icon: "Building2" },
  { name: "Student Accommodation", desc: "Bulk move-in/move-out logistics every term across university cities.", icon: "GraduationCap" },
  { name: "Furniture Shops", desc: "Reliable same-day and next-day furniture delivery & assembly.", icon: "Sofa" },
  { name: "Charity Shops", desc: "Donation collections and stock transfers between branches.", icon: "HeartHandshake" },
  { name: "Car Dealers", desc: "Vehicle movement, forecourt deliveries and trade collections.", icon: "Car" },
  { name: "Garages", desc: "Parts runs, courtesy-car moves and non-runner recovery.", icon: "Wrench" },
  { name: "Auction Buyers", desc: "Fast lot collection and delivery from auction houses UK-wide.", icon: "Gavel" },
  { name: "eBay / Marketplace Sellers", desc: "Pickup & delivery for large items your couriers won't take.", icon: "Package" },
  { name: "Retail Delivery", desc: "White-glove final-mile delivery for retail customers.", icon: "Truck" },
  { name: "Small E-commerce", desc: "Scalable dispatch and bulky-item fulfilment as you grow.", icon: "ShoppingCart" },
];

// ---- Fleet owners / investors ----
export const INVESTOR_HIGHLIGHTS = [
  { title: "Invest a Van with StreamVans", desc: "Fund a vehicle that earns on our marketplace — we operate it, you earn." },
  { title: "Partner Your Van", desc: "Already own a van? Put it to work on StreamVans jobs and share the revenue." },
  { title: "Fixed Return or Revenue Share", desc: "Choose a fixed monthly return or a share of the vehicle's revenue." },
];

export const INVESTOR_MODEL = [
  { label: "Vehicle", value: "LWB Transit / Luton van" },
  { label: "Indicative weekly revenue", value: "£700 – £1,200" },
  { label: "Operating costs (fuel, driver, platform)", value: "Deducted before share" },
  { label: "Investor share (revenue-share option)", value: "Agreed % of net" },
  { label: "Fixed-return option", value: "Set monthly figure, agreed in contract" },
];

export const INVESTOR_TERMS = [
  { title: "Vehicle requirements", body: "Euro 6 / ULEZ-compliant LWB Transit or Luton, under a set age and mileage, with valid MOT and service history." },
  { title: "Maintenance", body: "StreamVans manages day-to-day maintenance, servicing and cleaning; major repairs handled per the agreement." },
  { title: "Insurance", body: "Fleet operates under commercial Goods in Transit and motor insurance; cover terms confirmed in your contract." },
  { title: "Risk statement", body: "Returns are not guaranteed and depend on demand, utilisation and costs. This is a commercial arrangement, not a regulated investment product. Seek independent advice before committing." },
];
