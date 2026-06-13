import { useState, useEffect } from "react";
import { Link, NavLink } from "react-router-dom";
import { Menu, X, Phone, Mail, MessageCircle, ChevronDown } from "lucide-react";
import { BRAND } from "../../mock";
import { SERVICES, BUSINESS_INFO } from "../../content";

const MAIN_NAV = [
  { label: "Home", to: "/" },
  { label: "Fleet", to: "/fleet" },
  { label: "Areas", to: "/areas" },
  { label: "Business", to: "/business" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);
  const [marketOpen, setMarketOpen] = useState(false);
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
      {/* Top contact bar */}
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

      {/* Main nav */}
      <div className={`transition-all duration-300 ${scrolled ? "bg-white/95 backdrop-blur-md shadow-card py-2" : "bg-white py-3"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-3">
            <span className="h-12 w-12 rounded-xl bg-white border border-slate-200 flex items-center justify-center shadow-card overflow-hidden">
              <img src={BRAND.logo} alt="StreamVans Ltd logo" className="h-12 w-12 object-cover" />
            </span>
            <div className="leading-tight">
              <div className="font-heading font-extrabold text-lg sm:text-xl text-navy">Stream<span className="text-bright">Vans</span> <span className="text-slate-400 font-semibold text-sm">Ltd</span></div>
              <div className="text-[11px] text-slate-500 -mt-0.5 hidden sm:block">Removals • Logistics • Van Hire • Transport</div>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-6">
            <NavLink to="/" className={linkCls} end>Home</NavLink>
            <div className="relative" onMouseEnter={() => setServicesOpen(true)} onMouseLeave={() => setServicesOpen(false)}>
              <button className="inline-flex items-center gap-1 text-sm font-medium text-ink/80 hover:text-bright transition-colors">
                Services <ChevronDown className="h-4 w-4" />
              </button>
              {servicesOpen && (
                <div className="absolute left-0 top-full pt-3 w-64">
                  <div className="bg-white rounded-xl shadow-card border border-slate-100 p-2">
                    {SERVICES.map((s) => (
                      <Link key={s.slug} to={`/${s.slug}`} className="block px-3 py-2.5 rounded-lg text-sm text-ink/80 hover:bg-sky hover:text-brand transition-colors">{s.nav}</Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
            <NavLink to="/fleet" className={linkCls}>Fleet</NavLink>
            <NavLink to="/areas" className={linkCls}>Areas</NavLink>
            <div className="relative" onMouseEnter={() => setMarketOpen(true)} onMouseLeave={() => setMarketOpen(false)}>
              <button className="inline-flex items-center gap-1 text-sm font-medium text-ink/80 hover:text-bright transition-colors">
                Marketplace <ChevronDown className="h-4 w-4" />
              </button>
              {marketOpen && (
                <div className="absolute left-0 top-full pt-3 w-60">
                  <div className="bg-white rounded-xl shadow-card border border-slate-100 p-2">
                    <div className="px-3 pt-1 pb-1 text-[11px] font-semibold uppercase text-ink/40">For Customers</div>
                    <Link to="/post-job" className="block px-3 py-2 rounded-lg text-sm text-ink/80 hover:bg-sky hover:text-brand transition-colors">Post a Job for Drivers to Bid</Link>
                    <div className="px-3 pt-2 pb-1 text-[11px] font-semibold uppercase text-ink/40">For Drivers</div>
                    <Link to="/join-driver" className="block px-3 py-2 rounded-lg text-sm text-ink/80 hover:bg-sky hover:text-brand transition-colors">Join as a Driver</Link>
                    <Link to="/driver/dashboard" className="block px-3 py-2 rounded-lg text-sm text-ink/80 hover:bg-sky hover:text-brand transition-colors">Available Jobs</Link>
                    <Link to="/driver/login" className="block px-3 py-2 rounded-lg text-sm text-ink/80 hover:bg-sky hover:text-brand transition-colors">Driver Login</Link>
                  </div>
                </div>
              )}
            </div>
            <NavLink to="/business" className={linkCls}>Business</NavLink>
            <NavLink to="/about" className={linkCls}>About</NavLink>
            <NavLink to="/contact" className={linkCls}>Contact</NavLink>
            <Link to="/book" className="text-sm font-semibold text-ink/80 hover:text-bright">Book</Link>
            <Link to="/quote" className="inline-flex items-center gap-2 bg-brand hover:bg-navy text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors shadow-brand">Get Quote</Link>
          </nav>

          <button className="lg:hidden p-2 text-navy" onClick={() => setOpen((o) => !o)} aria-label="Toggle navigation">
            {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {open && (
        <div className="lg:hidden bg-white border-t border-slate-100 shadow-card max-h-[80vh] overflow-y-auto">
          <nav className="flex flex-col px-4 py-3">
            {MAIN_NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === "/"} onClick={() => setOpen(false)} className="py-3 text-ink/80 font-medium border-b border-slate-50">{n.label}</NavLink>
            ))}
            <div className="py-3 border-b border-slate-50">
              <div className="text-xs font-semibold uppercase text-ink/40 mb-2">Services</div>
              {SERVICES.map((s) => (
                <Link key={s.slug} to={`/${s.slug}`} onClick={() => setOpen(false)} className="block py-2 text-sm text-ink/80">{s.nav}</Link>
              ))}
            </div>
            <div className="py-3 border-b border-slate-50">
              <div className="text-xs font-semibold uppercase text-ink/40 mb-2">Marketplace</div>
              <Link to="/post-job" onClick={() => setOpen(false)} className="block py-2 text-sm text-ink/80">Post a Job</Link>
              <Link to="/join-driver" onClick={() => setOpen(false)} className="block py-2 text-sm text-ink/80">Join as a Driver</Link>
              <Link to="/driver/dashboard" onClick={() => setOpen(false)} className="block py-2 text-sm text-ink/80">Available Jobs</Link>
              <Link to="/driver/login" onClick={() => setOpen(false)} className="block py-2 text-sm text-ink/80">Driver Login</Link>
            </div>
            <Link to="/book" onClick={() => setOpen(false)} className="py-3 text-ink/80 font-medium border-b border-slate-50">Book Online</Link>
            <Link to="/quote" onClick={() => setOpen(false)} className="mt-3 inline-flex items-center justify-center gap-2 bg-brand text-white font-semibold px-4 py-3 rounded-lg">Get Quote</Link>
          </nav>
        </div>
      )}
    </header>
  );
}
