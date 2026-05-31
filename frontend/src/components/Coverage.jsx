import { MapPin, Truck, Clock } from "lucide-react";
import { BRAND } from "../mock";

const STATS = [
  { icon: Truck, value: "8", label: "Vehicles in fleet" },
  { icon: MapPin, value: "UK-wide", label: "Coverage from Dundee" },
  { icon: Clock, value: "7 days", label: "Flexible scheduling" },
];

export default function Coverage() {
  return (
    <section id="coverage" className="section-soft py-20 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-center">
        <div className="reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Nationwide Reach</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Based in Dundee, serving all of the UK
          </h2>
          <p className="mt-4 text-ink/70 max-w-xl">
            From local Dundee moves to long-distance removals and logistics across Scotland,
            England, Wales and beyond — StreamVans keeps you moving with fully insured,
            professional drivers and a modern, reliable fleet.
          </p>

          <div className="mt-8 grid grid-cols-3 gap-4">
            {STATS.map((s) => (
              <div key={s.label} className="bg-white rounded-xl border border-slate-100 shadow-card p-4 text-center">
                <s.icon className="h-6 w-6 text-bright mx-auto" />
                <div className="mt-2 font-heading font-extrabold text-xl text-navy">{s.value}</div>
                <div className="text-xs text-ink/60 mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>

          <div className="mt-8 rounded-xl bg-bright/10 border border-bright/20 px-5 py-4 text-sm text-ink/80">
            <strong className="text-brand">Launch Offer:</strong> 10% off your first booking — quote
            “PRICE LIST”. Plus, book a monthly rental and get the first week at 50% off.
          </div>
        </div>

        <div className="reveal flex justify-center">
          <div className="relative rounded-2xl overflow-hidden shadow-card bg-white p-3 max-w-md">
            <img
              src={BRAND.ukMap}
              alt="StreamVans UK coverage map"
              className="w-full rounded-xl"
              loading="lazy"
            />
          </div>
        </div>
      </div>
    </section>
  );
}
