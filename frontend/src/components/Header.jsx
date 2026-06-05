import { useState, useEffect } from "react";
import { Menu, X, Phone } from "lucide-react";
import { BRAND } from "../mock";

const NAV = [
  { label: "Services", href: "#services" },
  { label: "Coverage", href: "#coverage" },
  { label: "Availability", href: "#availability" },
  { label: "Book Online", href: "#booking" },
  { label: "Policies", href: "#policies" },
  { label: "Staff Login", href: "#staff" },
];

export default function Header() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${
        scrolled ? "bg-white/95 backdrop-blur-md shadow-card py-2" : "bg-white/80 backdrop-blur-sm py-3"
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 flex items-center justify-between">
        <a href="#home" className="flex items-center gap-3 group">
          <span className="h-12 w-12 rounded-xl bg-navy flex items-center justify-center shadow-card overflow-hidden">
            <img src={BRAND.logo} alt="StreamVans Ltd logo" className="h-11 w-11 object-contain" />
          </span>
          <div className="leading-tight">
            <div className="font-heading font-extrabold text-lg sm:text-xl text-navy">
              Stream<span className="text-bright">Vans</span>{" "}
              <span className="text-slate-400 font-semibold text-sm">Ltd</span>
            </div>
            <div className="text-[11px] text-slate-500 -mt-0.5 hidden sm:block">
              Removals & Logistics | Vehicle Rental
            </div>
          </div>
        </a>

        <nav className="hidden lg:flex items-center gap-7">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="nav-link text-sm font-medium text-ink/80 hover:text-bright transition-colors"
            >
              {n.label}
            </a>
          ))}
          <a
            href="#contact"
            className="inline-flex items-center gap-2 bg-brand hover:bg-navy text-white text-sm font-semibold px-4 py-2.5 rounded-lg transition-colors shadow-brand"
          >
            <Phone className="h-4 w-4" /> Call / WhatsApp
          </a>
        </nav>

        <button
          className="lg:hidden p-2 text-navy"
          onClick={() => setOpen((o) => !o)}
          aria-label="Toggle navigation"
        >
          {open ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {open && (
        <div className="lg:hidden bg-white border-t border-slate-100 shadow-card">
          <nav className="flex flex-col px-4 py-3">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                onClick={() => setOpen(false)}
                className="py-3 text-ink/80 font-medium border-b border-slate-50 last:border-0"
              >
                {n.label}
              </a>
            ))}
            <a
              href="#contact"
              onClick={() => setOpen(false)}
              className="mt-3 inline-flex items-center justify-center gap-2 bg-brand text-white font-semibold px-4 py-3 rounded-lg"
            >
              <Phone className="h-4 w-4" /> Call / WhatsApp
            </a>
          </nav>
        </div>
      )}
    </header>
  );
}
