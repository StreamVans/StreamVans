import { Link } from "react-router-dom";
import { ArrowRight, FileText, Truck } from "lucide-react";
import { MARKETPLACE_IMAGES } from "../../content";

export default function Hero() {
  return (
    <section className="hero-gradient relative pt-32 pb-20 sm:pt-36 sm:pb-24 overflow-hidden" data-testid="hero">
      <div className="absolute -top-20 -right-24 w-96 h-96 rounded-full bg-bright/20 blur-3xl" />
      <div className="absolute bottom-0 -left-24 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 relative">
        {/* Top: full-width headline + subheading + CTAs */}
        <div className="text-white text-center max-w-5xl mx-auto">
          <p className="inline-flex items-center gap-2 text-sky text-xs font-semibold uppercase tracking-[0.2em] bg-white/10 px-3 py-1.5 rounded-md border border-white/15">UK Transport Marketplace</p>
          <h1 className="mt-6 font-heading font-extrabold text-4xl sm:text-5xl lg:text-6xl xl:text-7xl leading-[1.05] tracking-tight">
            The UK's Trusted <span className="text-sky">Logistics &amp; Transport</span> Marketplace
          </h1>
          <p className="mt-6 text-lg sm:text-xl text-white/85 max-w-3xl mx-auto leading-relaxed">
            Connect with verified drivers, movers, and transport providers for removals, logistics, vehicle transport, and van hire across the UK.
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link to="/quote" data-testid="hero-cta-quote" className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-6 py-3.5 rounded-lg shadow-lg shadow-emerald-900/20 transition-colors">
              Get Instant Quote <ArrowRight className="h-5 w-5" />
            </Link>
            <Link to="/post-job" data-testid="hero-cta-post" className="inline-flex items-center gap-2 bg-bright hover:bg-brand text-white font-semibold px-6 py-3.5 rounded-lg transition-colors">
              <FileText className="h-5 w-5" /> Post a Job
            </Link>
            <Link to="/join-driver" data-testid="hero-cta-driver" className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-semibold px-6 py-3.5 rounded-lg transition-colors">
              <Truck className="h-5 w-5" /> Become a Driver
            </Link>
          </div>
        </div>

        {/* Below: wide image collage */}
        <div className="mt-12 sm:mt-14 grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4" data-testid="hero-collage">
          <div className="rounded-lg overflow-hidden ring-1 ring-white/20 col-span-2 sm:col-span-2">
            <img src={MARKETPLACE_IMAGES.driver} alt="Verified delivery driver" className="w-full h-48 sm:h-64 object-cover" />
          </div>
          <div className="rounded-lg overflow-hidden ring-1 ring-white/20">
            <img src={MARKETPLACE_IMAGES.logistics} alt="Logistics transport fleet" className="w-full h-48 sm:h-64 object-cover" />
          </div>
          <div className="rounded-lg overflow-hidden ring-1 ring-white/20">
            <img src={MARKETPLACE_IMAGES.customer} alt="Customer removals boxes" className="w-full h-48 sm:h-64 object-cover" />
          </div>
        </div>
      </div>
      <div className="absolute bottom-0 inset-x-0 leading-none">
        <svg viewBox="0 0 1440 80" className="w-full h-10 sm:h-14" preserveAspectRatio="none"><path fill="#ffffff" d="M0,40 C240,90 480,0 720,30 C960,60 1200,90 1440,40 L1440,80 L0,80 Z" /></svg>
      </div>
    </section>
  );
}
