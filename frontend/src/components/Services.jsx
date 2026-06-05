import { Car, Home, Package, Truck, GraduationCap, Check, ArrowRight } from "lucide-react";
import { SERVICE_CARDS, SPECIALIST_SERVICES } from "../mock";

const ICONS = { Car, Home, Package, Truck, GraduationCap };

export default function Services() {
  return (
    <section id="services" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Our Services</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Choose the service you need
          </h2>
          <p className="mt-4 text-ink/70">
            Book online, accept the correct agreement, receive a booking receipt, and choose
            online payment, PayPal or bank transfer.
          </p>
        </div>

        <div className="mt-14 grid md:grid-cols-3 gap-7">
          {SERVICE_CARDS.map((s, i) => {
            const Icon = ICONS[s.icon];
            return (
              <article
                key={s.title}
                className="card-lift reveal bg-white rounded-2xl border border-slate-100 shadow-card p-7 flex flex-col"
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <div className="h-14 w-14 rounded-xl bg-sky flex items-center justify-center">
                  <Icon className="h-7 w-7 text-brand" />
                </div>
                <h3 className="mt-5 font-heading font-bold text-xl text-navy">{s.title}</h3>
                <p className="mt-2 text-sm text-ink/70">{s.desc}</p>
                <ul className="mt-5 space-y-2.5 flex-1">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-sm text-ink/80">
                      <Check className="h-4 w-4 text-bright mt-0.5 shrink-0" /> {p}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 flex items-center justify-between pt-5 border-t border-slate-100">
                  <span className="font-heading font-bold text-brand">{s.from}</span>
                  <a href="#booking" className="inline-flex items-center gap-1.5 text-sm font-semibold text-bright hover:gap-2.5 transition-all">
                    Book now <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>

        {/* Specialist services */}
        <div className="mt-16 text-center max-w-2xl mx-auto reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Specialist Services</p>
          <h2 className="mt-2 font-heading font-extrabold text-2xl sm:text-3xl text-navy">
            Vehicle transport &amp; driving school car rental
          </h2>
        </div>
        <div className="mt-10 grid md:grid-cols-2 gap-7 max-w-4xl mx-auto">
          {SPECIALIST_SERVICES.map((s, i) => {
            const Icon = ICONS[s.icon];
            return (
              <article
                key={s.title}
                className="card-lift reveal bg-white rounded-2xl border border-slate-100 shadow-card p-7 flex flex-col"
                style={{ transitionDelay: `${i * 80}ms` }}
              >
                <div className="h-14 w-14 rounded-xl bg-sky flex items-center justify-center">
                  <Icon className="h-7 w-7 text-brand" />
                </div>
                <h3 className="mt-5 font-heading font-bold text-xl text-navy">{s.title}</h3>
                <p className="mt-2 text-sm text-ink/70">{s.desc}</p>
                <ul className="mt-5 space-y-2.5 flex-1">
                  {s.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-sm text-ink/80">
                      <Check className="h-4 w-4 text-bright mt-0.5 shrink-0" /> {p}
                    </li>
                  ))}
                </ul>
                <div className="mt-6 pt-5 border-t border-slate-100">
                  <a href="#contact" className="inline-flex items-center gap-1.5 text-sm font-semibold text-bright hover:gap-2.5 transition-all">
                    Get a quote <ArrowRight className="h-4 w-4" />
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
