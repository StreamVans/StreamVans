import { Link } from "react-router-dom";
import { Check, ArrowRight } from "lucide-react";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { FLEET } from "../content";
import SectionHeading from "../components/common/SectionHeading";

export default function Fleet() {
  useSeo("Our Fleet — Vans, Cars & Transporters | StreamVans Ltd", "Explore the StreamVans fleet: Transit vans, Luton vans with tail lift, delivery vans, cars and vehicle transporters for hire and transport across Scotland.", "/fleet");
  useReveal([]);
  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white text-center">
          <h1 className="font-heading font-extrabold text-4xl sm:text-5xl">Our Fleet</h1>
          <p className="mt-4 text-white/85 max-w-2xl mx-auto">A clean, modern and fully insured fleet — the right vehicle for every move, delivery and transport job.</p>
        </div>
      </section>
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {FLEET.map((f, i) => (
              <article key={f.name} className="card-lift reveal bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden" style={{ transitionDelay: `${i * 60}ms` }}>
                <div className="h-52 overflow-hidden"><img src={f.image} alt={f.name} className="w-full h-full object-cover" /></div>
                <div className="p-6">
                  <h3 className="font-heading font-bold text-navy text-lg">{f.name}</h3>
                  <p className="text-xs text-ink/50 mt-1">{f.specs}</p>
                  <div className="mt-3 text-xs font-semibold uppercase tracking-wide text-ink/40">Ideal for</div>
                  <ul className="mt-1.5 space-y-1.5">
                    {f.ideal.map((it) => (<li key={it} className="flex items-center gap-2 text-sm text-ink/75"><Check className="h-4 w-4 text-bright" /> {it}</li>))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-12 text-center reveal">
            <Link to="/quote" className="inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">Get a Quote <ArrowRight className="h-5 w-5" /></Link>
          </div>
        </div>
      </section>
    </>
  );
}
