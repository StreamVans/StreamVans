import { Phone, Mail } from "lucide-react";
import { BRAND } from "../mock";

const LINKS = [
  { label: "Services", href: "#services" },
  { label: "Availability", href: "#availability" },
  { label: "Book Online", href: "#booking" },
  { label: "Policies", href: "#policies" },
  { label: "Staff Login", href: "#staff" },
];

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-navy text-white/80">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid md:grid-cols-3 gap-10">
        <div>
          <div className="flex items-center gap-3">
            <img src={BRAND.logo} alt="StreamVans Ltd" className="h-12 w-12 object-contain" />
            <span className="font-heading font-extrabold text-xl text-white">
              Stream<span className="text-bright">Vans</span> <span className="text-white/50 text-sm">Ltd</span>
            </span>
          </div>
          <p className="mt-4 text-sm max-w-xs">
            Removals, logistics, van hire and self-drive vehicle rental from Dundee across
            Scotland and the UK. Instant Booking • Instant Quote • Flexible Moving.
          </p>
        </div>

        <div>
          <h4 className="font-heading font-semibold text-white">Quick Links</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            {LINKS.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="hover:text-bright transition-colors">{l.label}</a>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h4 className="font-heading font-semibold text-white">Get in touch</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-bright" /> {BRAND.phone}</li>
            <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-bright" /> {BRAND.email}</li>
            <li className="text-white/60">{BRAND.base}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-white/60">
          <p>© {year} StreamVans Ltd. All rights reserved.</p>
          <p>Instant Booking • Instant Quote • Flexible Moving</p>
        </div>
      </div>
    </footer>
  );
}
