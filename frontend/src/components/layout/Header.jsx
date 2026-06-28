import { useState, useEffect } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X, Phone, Mail, MessageCircle, ChevronDown, FileText, CalendarCheck } from "lucide-react";
import { BRAND } from "../../mock";
import { BUSINESS_INFO } from "../../content";

const NAV = [
  { label: "Home", to: "/" },
  {
    label: "Services",
    items: [
      { label: "Removals", to: "/removals" },
      { label: "Single Item", to: "/single-item" },
      { label: "Man & Van", to: "/post-job" },
      { label: "Vehicle Transport", to: "/vehicle-transport" },
      { label: "Business Logistics", to: "/logistics" },
      { label: "Van Hire", to: "/van-hire" },
      { label: "Driving School Vehicles", to: "/driving-school" },
    ],
  },
  {
    label: "Marketplace",
    items: [
      { label: "Post a Job", to: "/post-job" },
      { label: "Browse Jobs", to: "/driver/dashboard" },
      { label: "Get Quotes", to: "/quote" },
      { label: "Track My Jobs", to: "/my-jobs" },
    ],
  },
  {
    label: "Drivers",
    items: [
      { label: "Become a Driver", to: "/join-driver" },
      { label: "Driver Login", to: "/driver/login" },
      { label: "Driver Requirements", to: "/join-driver" },
    ],
  },
  {
    label: "Business",
    items: [
      { label: "Business Contracts", to: "/business-contracts" },
      { label: "Contract Logistics", to: "/business" },
      { label: "Fleet Owners / Investors", to: "/fleet-owners" },
      { label: "Corporate Accounts", to: "/business" },
    ],
  },
  {
    label: "About",
    items: [
      { label: "About StreamVans", to: "/about" },
      { label: "Meet the Founder", to: "/about#founder" },
      { label: "Revenue Model", to: "/revenue-model" },
    ],
  },
  { label: "Contact", to: "/contact" },
];

function Dropdown({ item }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button className="inline-flex items-center gap-1 text-sm font-medium text-ink/80 hover:text-bright transition-colors" data-testid={`nav-${item.label.toLowerCase()}`}>
        {item.label} <ChevronDown className="h-4 w-4" />
      </button>
      {open && (
        <div className="absolute left-0 top-full pt-3 w-60">
          <div className="bg-white rounded-lg shadow-card border border-slate-100 p-2">
            {item.items.map((s, i) => (
              <Link key={`${s.label}-${i}`} to={s.to} className="block px-3 py-2.5 rounded-md text-sm text-ink/80 hover:bg-sky hover:text-brand transition-colors">{s.label}</Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const linkCls = ({ isActive }) =>
    `text-sm font-medium transition-colors ${isActive ? "text-bright" : "text-ink/80 hover:text-bright"}`;

  return (
    <header className="fixed top-0 inset-x-0 z-50">
      <div className="hidden md:block bg-navy text-white/90 text-xs">
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between h-9">
          <div className="flex items-center gap-5">
            <a href={`tel:${BUSINESS_INFO.phone.replace(/\s/g, "")}`} className="inline-flex items-center gap-1.5 hover:text-sky"><Phone className="h-3.5 w-3.5" /> {BUSINESS_INFO.phone}</a>
            <a href={`mailto:${BUSINESS_INFO.email}`} className="inline-flex items-center gap-1.5 hover:text-sky"><Mail className="h-3.5 w-3.5" /> {BUSINESS_INFO.email}</a>
          </div>
          <div className="flex items-center gap-5">
            <span className="text-white/60">{BUSINESS_INFO.base}</span>
            <a href={`https://wa.me/${BUSINESS_INFO.whatsapp.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sky hover:text-white"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>
          </div>
        </div>
      </div>

      <div className={`transition-all duration-300 ${scrolled ? "bg-white/95 backdrop-blur-md shadow-card py-2" : "bg-white py-3"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <span className="h-12 w-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-card overflow-hidden">
              <img src={BRAND.logo} alt="StreamVans Ltd logo" className="h-12 w-12 object-cover" />
            </span>
            <div className="leading-tight">
              <div className="font-heading font-extrabold text-lg sm:text-xl text-navy">Stream<span className="text-bright">Vans</span> <span className="text-slate-400 font-semibold text-sm">Ltd</span></div>
              <div className="text-[11px] text-slate-500 -mt-0.5 hidden sm:block">UK Transport &amp; Logistics Marketplace</div>
            </div>
          </Link>

          <nav className="hidden xl:flex items-center gap-6">
            {NAV.map((n) => (n.items ? <Dropdown key={n.label} item={n} /> : <NavLink key={n.label} to={n.to} className={linkCls} end={n.to === "/"}>{n.label}</NavLink>))}
          </nav>

          <div className="hidden xl:flex items-center gap-2.5 shrink-0">
            <Link to="/book" data-testid="nav-instant-booking" className="inline-flex items-center gap-1.5 bg-brand hover:bg-navy text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"><CalendarCheck className="h-4 w-4" /> Instant Booking</Link>
            <Link to="/post-job" data-testid="nav-post-job" className="inline-flex items-center gap-1.5 bg-bright hover:bg-brand text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors"><FileText className="h-4 w-4" /> Post a Job</Link>
            <Link to="/quote" data-testid="nav-get-quote" className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors">Get Instant Quote</Link>
          </div>

          <button className="xl:hidden p-2 text-navy" onClick={() => setOpen((o) => !o)} aria-label="Toggle navigation" data-testid="mobile-menu-toggle">
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="xl:hidden bg-white border-t border-slate-100 shadow-card max-h-[80vh] overflow-y-auto" data-testid="mobile-nav">
          <nav className="flex flex-col px-4 py-3">
            {NAV.map((n) =>
              n.items ? (
                <div key={n.label} className="py-3 border-b border-slate-50">
                  <div className="text-xs font-semibold uppercase text-ink/40 mb-2">{n.label}</div>
                  {n.items.map((s, i) => (
                    <Link key={`${s.label}-${i}`} to={s.to} onClick={() => setOpen(false)} className="block py-2 text-sm text-ink/80">{s.label}</Link>
                  ))}
                </div>
              ) : (
                <NavLink key={n.label} to={n.to} end={n.to === "/"} onClick={() => setOpen(false)} className="py-3 text-ink/80 font-medium border-b border-slate-50">{n.label}</NavLink>
              )
            )}
            <Link to="/book" onClick={() => setOpen(false)} data-testid="mobile-instant-booking" className="mt-3 inline-flex items-center justify-center gap-1.5 bg-brand text-white font-semibold px-4 py-3 rounded-lg"><CalendarCheck className="h-4 w-4" /> Instant Booking</Link>
            <div className="flex gap-2 mt-2">
              <Link to="/post-job" onClick={() => setOpen(false)} className="flex-1 inline-flex items-center justify-center gap-1.5 bg-bright text-white font-semibold px-4 py-3 rounded-lg">Post a Job</Link>
              <Link to="/quote" onClick={() => setOpen(false)} className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 text-white font-semibold px-4 py-3 rounded-lg">Get Quote</Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
