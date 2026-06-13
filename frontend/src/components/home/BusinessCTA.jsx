import { Link } from "react-router-dom";
import { ArrowRight, Building2, Check } from "lucide-react";
import { BUSINESS_SOLUTIONS, MARKETPLACE_IMAGES } from "../../content";
import SectionHeading from "../common/SectionHeading";

export default function BusinessCTA() {
  return (
    <section className="py-20 sm:py-24 bg-white" data-testid="business-solutions">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Business Solutions" title="Logistics solutions for businesses" subtitle="Dedicated capacity, contract logistics and last-mile delivery for retailers, e-commerce and construction." />
        <div className="mt-12 grid lg:grid-cols-2 gap-8 items-center">
          <div className="rounded-xl overflow-hidden ring-1 ring-slate-200">
            <img src={MARKETPLACE_IMAGES.logistics} alt="Business logistics fleet" className="w-full h-72 lg:h-full object-cover" />
          </div>
          <div>
            <div className="grid sm:grid-cols-2 gap-3">
              {BUSINESS_SOLUTIONS.map((s) => (
                <div key={s} className="flex items-center gap-2.5 rounded-lg border border-slate-200 px-4 py-3.5 text-sm font-medium text-ink/80">
                  <Check className="h-4 w-4 text-emerald-600 shrink-0" /> {s}
                </div>
              ))}
            </div>
            <Link to="/business" data-testid="business-quote-cta" className="mt-7 inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-7 py-3.5 rounded-lg transition-colors">
              <Building2 className="h-5 w-5" /> Request Business Quote <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
