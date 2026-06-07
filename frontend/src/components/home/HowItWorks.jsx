import { HOW_IT_WORKS } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function HowItWorks() {
  return (
    <section className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="How It Works" title="Booked in minutes, handled by professionals" />
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {HOW_IT_WORKS.map((s, i) => (
            <div key={s.step} className="reveal relative bg-sky/60 rounded-2xl p-6" style={{ transitionDelay: `${i * 70}ms` }}>
              <div className="h-12 w-12 rounded-xl bg-brand text-white font-heading font-extrabold text-xl flex items-center justify-center shadow-brand">{s.step}</div>
              <h3 className="mt-4 font-heading font-bold text-navy">{s.title}</h3>
              <p className="mt-2 text-sm text-ink/70">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
