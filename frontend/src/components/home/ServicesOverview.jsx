import { Link } from "react-router-dom";
import * as Icons from "lucide-react";
import { MARKETPLACE_SERVICES } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function ServicesOverview() {
  return (
    <section className="py-20 sm:py-24 bg-white" data-testid="services-overview">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Our Services" title="One marketplace for every transport need" subtitle="From a single-item move to nationwide business logistics — post a job and get matched with verified providers." />
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {MARKETPLACE_SERVICES.map((s, i) => {
            const Icon = Icons[s.icon] || Icons.Package;
            return (
              <Link
                key={s.title}
                to={s.to}
                data-testid={`service-card-${i}`}
                className="reveal group rounded-lg border border-slate-200 bg-white p-6 flex flex-col hover:border-brand transition-colors"
                style={{ transitionDelay: `${i * 50}ms` }}
              >
                <span className="h-11 w-11 rounded-md bg-sky flex items-center justify-center group-hover:bg-brand transition-colors">
                  <Icon className="h-6 w-6 text-brand group-hover:text-white transition-colors" />
                </span>
                <h3 className="mt-4 font-heading font-bold text-navy">{s.title}</h3>
                <p className="mt-1.5 text-sm text-ink/60 flex-1 leading-relaxed">{s.desc}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-bright group-hover:gap-2.5 transition-all">
                  Learn more <Icons.ArrowRight className="h-4 w-4" />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}
