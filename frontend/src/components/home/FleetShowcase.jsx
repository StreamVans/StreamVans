import { Link } from "react-router-dom";
import { Check, ArrowRight } from "lucide-react";
import { VEHICLE_IMAGES } from "../../mock";
import SectionHeading from "../common/SectionHeading";

const VEHICLES = [
  {
    img: VEHICLE_IMAGES.transit,
    name: "Large Transit Van LWB",
    specs: "High-roof LWB \u2022 up to ~1,200kg",
    ideal: ["House & flat moves", "Business deliveries", "Furniture transport"],
  },
  {
    img: VEHICLE_IMAGES.luton,
    name: "Luton Van with Tail Lift",
    specs: "Box body \u2022 tail lift \u2022 large capacity",
    ideal: ["3+ bed removals", "Heavy & bulky items", "Pallets & appliances"],
  },
  {
    img: VEHICLE_IMAGES.car,
    name: "Small / Medium Car",
    specs: "Manual & automatic \u2022 economical",
    ideal: ["Driving lessons", "Self-drive hire", "City driving"],
  },
  {
    img: VEHICLE_IMAGES.transporter,
    name: "Vehicle Transporter",
    specs: "Multi-car carrier \u2022 secure & insured",
    ideal: ["Car transport UK-wide", "Auction & dealer delivery", "Non-runner recovery"],
    to: "/vehicle-transport",
  },
];

export default function FleetShowcase() {
  return (
    <section className="py-20 sm:py-24 bg-slate-50" data-testid="fleet-showcase">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Our Fleet" title="The right vehicle for every job" subtitle="From extra-large Transit vans and tail-lift Luton vans to economical cars \u2014 clean, well-maintained and fully insured." />
        <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {VEHICLES.map((v, i) => {
            const Wrapper = v.to ? Link : "div";
            const wrapperProps = v.to ? { to: v.to } : {};
            return (
              <Wrapper key={v.name} {...wrapperProps} data-testid={`fleet-vehicle-${i}`} className="reveal card-lift bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden flex flex-col" style={{ transitionDelay: `${i * 70}ms` }}>
                <img src={v.img} alt={v.name} className="w-full h-52 object-contain bg-slate-50" loading="lazy" />
                <div className="p-6 flex flex-col flex-1">
                  <h3 className="font-heading font-bold text-navy text-lg">{v.name}</h3>
                  <p className="text-sm text-bright font-medium mt-1">{v.specs}</p>
                  <ul className="mt-4 space-y-2 flex-1">
                    {v.ideal.map((t) => (
                      <li key={t} className="flex items-center gap-2 text-sm text-ink/70"><Check className="h-4 w-4 text-bright shrink-0" /> {t}</li>
                    ))}
                  </ul>
                  {v.to && <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-bright">Learn more <ArrowRight className="h-4 w-4" /></span>}
                </div>
              </Wrapper>
            );
          })}
        </div>
        <div className="mt-10 text-center">
          <Link to="/quote" data-testid="fleet-cta" className="btn-shimmer inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-7 py-3.5 rounded-xl transition-colors shadow-brand">Get an Instant Quote <ArrowRight className="h-5 w-5" /></Link>
        </div>
      </div>
    </section>
  );
}
