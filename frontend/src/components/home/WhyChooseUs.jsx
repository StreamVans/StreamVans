import * as Icons from "lucide-react";
import { WHY_CHOOSE_US } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function WhyChooseUs() {
  return (
    <section className="section-soft py-20 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Why Choose StreamVans" title="A transport partner you can trust" subtitle="Thousands of safe miles, fully insured and customer-focused from quote to completion." />
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {WHY_CHOOSE_US.map((w, i) => {
            const Icon = Icons[w.icon] || Icons.Check;
            return (
              <div key={w.title} className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6" style={{ transitionDelay: `${i * 60}ms` }}>
                <div className="h-12 w-12 rounded-xl bg-sky flex items-center justify-center"><Icon className="h-6 w-6 text-brand" /></div>
                <h3 className="mt-4 font-heading font-bold text-navy">{w.title}</h3>
                <p className="mt-2 text-sm text-ink/70">{w.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
