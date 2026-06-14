import { Link } from "react-router-dom";
import { Phone, Mail, MapPin, MessageCircle, ShieldCheck } from "lucide-react";
import { BRAND } from "../../mock";
import { SERVICES, AREA_PAGES, LEGAL_DOCS, BUSINESS_INFO, TRUST_BADGES } from "../../content";

export default function Footer() {
  const year = new Date().getFullYear();
  return (
    <footer className="bg-navy text-white/80">
      {/* Trust strip */}
      <div className="border-b border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 grid grid-cols-2 md:grid-cols-4 gap-4">
          {TRUST_BADGES.map((b) => (
            <div key={b} className="flex items-center gap-2 text-sm text-white/90">
              <ShieldCheck className="h-5 w-5 text-sky shrink-0" /> {b}
            </div>
          ))}
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid md:grid-cols-4 gap-10">
        <div>
          <div className="flex items-center gap-3">
            <span className="h-12 w-12 rounded-xl bg-white flex items-center justify-center overflow-hidden">
              <img src={BRAND.logo} alt="StreamVans Ltd" className="h-12 w-12 object-cover" />
            </span>
            <span className="font-heading font-extrabold text-xl text-white">Stream<span className="text-bright">Vans</span> <span className="text-white/50 text-sm">Ltd</span></span>
          </div>
          <p className="mt-4 text-sm max-w-xs">Professional removals, logistics, van hire, vehicle transport and driving school car rental across Scotland and the UK.</p>
          <div className="mt-4 text-xs text-white/55 space-y-1" data-testid="footer-company-details">
            <div>Company No: {BUSINESS_INFO.companyNumber}</div>
            <div>Reg. Office: {BUSINESS_INFO.registeredAddress}</div>
            <div>Trading: {BUSINESS_INFO.tradingAddress}</div>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-4 gap-y-2 text-sm">
            <Link to="/post-job" className="hover:text-bright transition-colors">Post a Job</Link>
            <Link to="/join-driver" className="hover:text-bright transition-colors">Become a Driver</Link>
            <Link to="/driver/login" className="hover:text-bright transition-colors">Driver Login</Link>
            <Link to="/fleet" className="hover:text-bright transition-colors">Fleet</Link>
            <Link to="/areas" className="hover:text-bright transition-colors">Service Areas</Link>
            <Link to="/revenue-model" className="hover:text-bright transition-colors">Revenue Model</Link>
            <Link to="/business" className="hover:text-bright transition-colors">Business</Link>
          </div>
        </div>

        <div>
          <h4 className="font-heading font-semibold text-white">Services</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            {SERVICES.map((s) => (<li key={s.slug}><Link to={`/${s.slug}`} className="hover:text-bright transition-colors">{s.nav}</Link></li>))}
          </ul>
        </div>

        <div>
          <h4 className="font-heading font-semibold text-white">Service Areas</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            {AREA_PAGES.map((a) => (<li key={a.slug}><Link to={`/areas/${a.slug}`} className="hover:text-bright transition-colors">Removals {a.name}</Link></li>))}
          </ul>
        </div>

        <div>
          <h4 className="font-heading font-semibold text-white">Get in touch</h4>
          <ul className="mt-4 space-y-2.5 text-sm">
            <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-bright" /> {BUSINESS_INFO.phone}</li>
            <li className="flex items-center gap-2"><MessageCircle className="h-4 w-4 text-bright" /> {BUSINESS_INFO.whatsapp} / {BUSINESS_INFO.whatsapp2}</li>
            <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-bright" /> {BUSINESS_INFO.email}</li>
            <li className="flex items-center gap-2"><MapPin className="h-4 w-4 text-bright" /> {BRAND.base}</li>
            <li><a href={`https://wa.me/${BUSINESS_INFO.whatsapp.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 mt-2 bg-brand hover:bg-bright text-white font-semibold px-4 py-2.5 rounded-lg transition-colors"><MessageCircle className="h-4 w-4" /> WhatsApp Us</a></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/60">
          <p>© {year} StreamVans Ltd. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            {LEGAL_DOCS.map((d) => (<Link key={d.slug} to={`/legal/${d.slug}`} className="hover:text-bright">{d.title}</Link>))}
            <Link to="/staff" data-testid="footer-staff-login" className="hover:text-bright">Staff Login</Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
