import { Link } from "react-router-dom";
import { ArrowRight, Building2 } from "lucide-react";
import { BUSINESS_SECTORS, IMAGES } from "../../content";

export default function BusinessCTA() {
  return (
    <section className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="reveal rounded-3xl overflow-hidden bg-navy relative">
          <img src={IMAGES.carTransporter2} alt="" className="absolute inset-0 w-full h-full object-cover opacity-20" />
          <div className="relative p-8 sm:p-12 grid lg:grid-cols-2 gap-8 items-center">
            <div className="text-white">
              <span className="inline-flex items-center gap-2 text-sky text-sm font-semibold"><Building2 className="h-4 w-4" /> Business Logistics Solutions</span>
              <h2 className="mt-3 font-heading font-extrabold text-3xl sm:text-4xl">Logistics partnerships for growing businesses</h2>
              <p className="mt-4 text-white/85 max-w-lg">Dedicated drivers, contract logistics and multi-drop delivery for retailers, e-commerce, construction, property companies, driving schools and dealerships.</p>
              <Link to="/business" className="mt-6 inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand hover:shadow-lg transition-shadow">Request Business Partnership <ArrowRight className="h-5 w-5" /></Link>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {BUSINESS_SECTORS.map((s) => (
                <div key={s} className="bg-white/10 backdrop-blur border border-white/10 rounded-xl px-4 py-3 text-sm font-medium text-white">{s}</div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
