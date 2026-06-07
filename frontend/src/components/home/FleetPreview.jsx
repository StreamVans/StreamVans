import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import { FLEET } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function FleetPreview() {
  return (
    <section className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Our Fleet" title="The right vehicle for every job" subtitle="A clean, modern and well-maintained fleet of vans, cars and transporters." />
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
          {FLEET.slice(0, 3).map((f, i) => (
            <article key={f.name} className="card-lift reveal bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden" style={{ transitionDelay: `${i * 70}ms` }}>
              <div className="h-48 overflow-hidden"><img src={f.image} alt={f.name} className="w-full h-full object-cover" /></div>
              <div className="p-6">
                <h3 className="font-heading font-bold text-navy">{f.name}</h3>
                <p className="text-xs text-ink/50 mt-1">{f.specs}</p>
                <ul className="mt-3 space-y-1.5">
                  {f.ideal.map((it) => (<li key={it} className="flex items-center gap-2 text-sm text-ink/75"><Check className="h-4 w-4 text-bright" /> {it}</li>))}
                </ul>
              </div>
            </article>
          ))}
        </div>
        <div className="mt-10 text-center reveal">
          <Link to="/fleet" className="inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">View Full Fleet <ArrowRight className="h-5 w-5" /></Link>
        </div>
      </div>
    </section>
  );
}
