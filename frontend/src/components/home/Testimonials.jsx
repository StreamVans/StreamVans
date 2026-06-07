import { Star } from "lucide-react";
import { TESTIMONIALS } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function Testimonials() {
  return (
    <section className="section-soft py-20 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Customer Reviews" title="What our customers say" subtitle="Real, friendly service across Scotland and the UK." />
        <p className="text-center text-xs text-ink/40 mt-2 reveal">Sample testimonials shown for illustration — to be replaced with verified Google reviews.</p>
        <div className="mt-12 grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {TESTIMONIALS.map((t, i) => (
            <figure key={t.name} className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 flex flex-col" style={{ transitionDelay: `${i * 60}ms` }}>
              <div className="flex gap-0.5 text-amber-400">
                {Array.from({ length: t.rating }).map((_, idx) => (<Star key={`${t.name}-star-${idx}`} className="h-4 w-4 fill-amber-400" />))}
              </div>
              <blockquote className="mt-3 text-sm text-ink/80 flex-1">“{t.text}”</blockquote>
              <figcaption className="mt-4 pt-4 border-t border-slate-100">
                <div className="font-heading font-semibold text-navy">{t.name}</div>
                <div className="text-xs text-ink/50">{t.location}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
