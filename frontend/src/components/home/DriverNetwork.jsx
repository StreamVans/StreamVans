import { Link } from "react-router-dom";
import * as Icons from "lucide-react";
import { ArrowRight } from "lucide-react";
import { DRIVER_BENEFITS, MARKETPLACE_IMAGES } from "../../content";

export default function DriverNetwork() {
  return (
    <section className="py-20 sm:py-24 bg-navy text-white relative overflow-hidden" data-testid="driver-network">
      <img src={MARKETPLACE_IMAGES.road} alt="" className="absolute inset-0 w-full h-full object-cover opacity-15" />
      <div className="absolute inset-0 bg-gradient-to-r from-navy via-navy/95 to-navy/70" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative grid lg:grid-cols-2 gap-12 items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky">For Drivers</p>
          <h2 className="mt-3 font-heading font-extrabold text-3xl sm:text-4xl tracking-tight">Join the StreamVans Driver Network</h2>
          <p className="mt-4 text-white/80 max-w-lg leading-relaxed">Free to join, no monthly fees. Get verified, bid for jobs and grow your transport business with a steady flow of work across the UK.</p>
          <Link to="/join-driver" data-testid="driver-network-cta" className="mt-7 inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-semibold px-7 py-3.5 rounded-lg transition-colors">
            Become a Partner Driver <ArrowRight className="h-5 w-5" />
          </Link>
        </div>
        <div className="grid sm:grid-cols-2 gap-3">
          {DRIVER_BENEFITS.map((b) => {
            const Icon = Icons[b.icon] || Icons.Check;
            return (
              <div key={b.title} className="rounded-lg bg-white/5 border border-white/10 p-5 backdrop-blur-sm">
                <Icon className="h-6 w-6 text-sky" />
                <h3 className="mt-3 font-heading font-bold text-white">{b.title}</h3>
                <p className="mt-1 text-sm text-white/65 leading-relaxed">{b.desc}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
