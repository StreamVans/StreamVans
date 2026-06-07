import { Link } from "react-router-dom";
import { Home, Package, Car, Truck, GraduationCap, ArrowRight } from "lucide-react";
import { SERVICES } from "../../content";
import SectionHeading from "../common/SectionHeading";

const ICONS = { removals: Home, logistics: Package, "van-hire": Car, "driving-school": GraduationCap, "vehicle-transport": Truck };

export default function ServicesOverview() {
  return (
    <section className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Our Services" title="Everything you need to move" subtitle="Five dedicated services, one trusted Scottish company. Pick a service to see details and pricing." />
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {SERVICES.map((s, i) => {
            const Icon = ICONS[s.slug] || Package;
            return (
              <Link key={s.slug} to={`/${s.slug}`} className="card-lift reveal group bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden flex flex-col" style={{ transitionDelay: `${i * 70}ms` }}>
                <div className="relative h-44 overflow-hidden">
                  <img src={s.image} alt={s.nav} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                  <div className="absolute inset-0 bg-gradient-to-t from-navy/70 to-transparent" />
                  <div className="absolute bottom-3 left-3 flex items-center gap-2 text-white">
                    <span className="h-9 w-9 rounded-lg bg-white/20 backdrop-blur flex items-center justify-center"><Icon className="h-5 w-5" /></span>
                    <span className="font-heading font-bold">{s.nav}</span>
                  </div>
                </div>
                <div className="p-6 flex-1 flex flex-col">
                  <p className="text-sm text-ink/70 flex-1">{s.tagline}</p>
                  <div className="mt-4 flex items-center justify-between pt-4 border-t border-slate-100">
                    <span className="font-heading font-bold text-brand text-sm">{s.priceHint}</span>
                    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-bright group-hover:gap-2.5 transition-all">View <ArrowRight className="h-4 w-4" /></span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
