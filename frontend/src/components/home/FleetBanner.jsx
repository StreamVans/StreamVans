import { Link } from "react-router-dom";
import { ArrowRight, ShieldCheck } from "lucide-react";

const FLEET_IMG = "https://customer-assets.emergentagent.com/job_pro-website-design-1/artifacts/dwpy4ur5_Screenshot%202026-06-20%20025613.png";

export default function FleetBanner() {
  return (
    <section className="relative overflow-hidden" data-testid="fleet-banner">
      <img src={FLEET_IMG} alt="StreamVans fleet of vans ready for removals, deliveries and transport across the UK" className="w-full h-[340px] sm:h-[460px] object-cover object-center" loading="lazy" />
      <div className="absolute inset-0 bg-gradient-to-r from-navy/90 via-navy/60 to-transparent" />
      <div className="absolute inset-0 flex items-center">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 w-full">
          <div className="max-w-xl text-white">
            <span className="inline-flex items-center gap-2 text-sky text-xs font-semibold uppercase tracking-[0.2em] bg-white/10 px-3 py-1.5 rounded-md border border-white/15">
              <ShieldCheck className="h-4 w-4" /> Our Fleet
            </span>
            <h2 className="mt-5 font-heading font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-tight">
              A growing fleet, ready across the UK
            </h2>
            <p className="mt-4 text-base sm:text-lg text-white/85">
              Clean, well-maintained and fully insured vans and transporters — from single-item deliveries to full house removals and nationwide vehicle transport.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/quote" data-testid="fleet-banner-quote" className="btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand">
                Get an Instant Quote <ArrowRight className="h-5 w-5" />
              </Link>
              <Link to="/post-job" data-testid="fleet-banner-post" className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/10 transition-colors">
                Post a Job
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
