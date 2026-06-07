import { Building2, Check, ArrowRight } from "lucide-react";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { BUSINESS_SECTORS, IMAGES } from "../content";
import QuoteForm from "../components/QuoteForm";
import SectionHeading from "../components/common/SectionHeading";

const BENEFITS = [
  "Dedicated driver & van options", "Multi-drop delivery routes", "Same-day & scheduled logistics",
  "Contract discounts (3+ months)", "Real-time updates", "Cargo insurance up to £15,000/load",
];

export default function Business() {
  useSeo("Business Logistics Solutions & Partnerships | StreamVans Ltd", "Business logistics and delivery partnerships for retailers, e-commerce, construction, property companies, driving schools and dealerships across Scotland and the UK.", "/business");
  useReveal([]);
  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white">
          <span className="inline-flex items-center gap-2 text-sky text-sm font-semibold"><Building2 className="h-4 w-4" /> For Businesses</span>
          <h1 className="mt-3 font-heading font-extrabold text-4xl sm:text-5xl">Business Logistics Solutions</h1>
          <p className="mt-4 text-white/85 max-w-2xl">Scalable, reliable transport and delivery partnerships for growing businesses across Scotland and the UK.</p>
        </div>
      </section>
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-start">
          <div className="reveal">
            <SectionHeading center={false} eyebrow="Who we work with" title="Trusted by businesses across sectors" />
            <div className="mt-6 grid grid-cols-2 gap-3">
              {BUSINESS_SECTORS.map((s) => (<div key={s} className="bg-sky rounded-xl px-4 py-3 text-sm font-medium text-navy">{s}</div>))}
            </div>
            <h3 className="mt-10 font-heading font-bold text-navy text-lg">What you get</h3>
            <ul className="mt-4 grid sm:grid-cols-2 gap-2.5">
              {BENEFITS.map((b) => (<li key={b} className="flex items-center gap-2 text-sm text-ink/75"><Check className="h-4 w-4 text-bright" /> {b}</li>))}
            </ul>
            <div className="mt-8 rounded-2xl overflow-hidden shadow-card"><img src={IMAGES.deliveryVan} alt="StreamVans business logistics fleet" className="w-full h-64 object-cover" /></div>
          </div>
          <div className="reveal lg:sticky lg:top-28">
            <div className="bg-sky rounded-2xl p-6">
              <h3 className="font-heading font-bold text-navy text-lg flex items-center gap-2"><ArrowRight className="h-5 w-5 text-bright" /> Request Business Partnership</h3>
              <p className="text-sm text-ink/70 mt-1 mb-4">Tell us about your needs and we’ll propose a tailored logistics plan.</p>
              <QuoteForm compact />
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
