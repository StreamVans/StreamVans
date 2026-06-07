import { Link } from "react-router-dom";
import { ArrowRight, Phone, Zap, ShieldCheck, BadgeCheck } from "lucide-react";
import { IMAGES, BUSINESS_INFO } from "../../content";

export default function Hero() {
  return (
    <section className="hero-gradient relative pt-36 pb-24 sm:pt-40 sm:pb-28 overflow-hidden">
      <div className="absolute -top-20 -right-24 w-96 h-96 rounded-full bg-bright/20 blur-3xl" />
      <div className="absolute bottom-0 -left-24 w-80 h-80 rounded-full bg-white/10 blur-3xl" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 relative">
        <div className="max-w-4xl mx-auto text-center text-white">
          <p className="inline-flex items-center gap-2 text-sky text-sm font-medium bg-white/10 px-3 py-1.5 rounded-full border border-white/15">{BUSINESS_INFO.base}</p>
          <h1 className="mt-5 font-heading font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-[1.07]">
            Reliable Removals, Logistics, Van Hire &amp; Vehicle Transport <span className="text-sky">Across Scotland &amp; the UK</span>
          </h1>
          <p className="mt-5 text-lg text-white/85 max-w-2xl mx-auto">Affordable, insured and professional transport solutions for homes, businesses and driving schools.</p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link to="/quote" className="btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand hover:shadow-lg transition-shadow">Get Instant Quote <ArrowRight className="h-5 w-5" /></Link>
            <Link to="/book" className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/10 transition-colors">Book Online</Link>
            <a href={`tel:${BUSINESS_INFO.mobile.replace(/\s/g, "")}`} className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/10 transition-colors"><Phone className="h-5 w-5" /> Call Now</a>
          </div>
          <div className="mt-9 flex flex-wrap justify-center gap-x-7 gap-y-3 text-sm text-white/90">
            <span className="inline-flex items-center gap-2"><Zap className="h-4 w-4 text-sky" /> Instant Quote</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-sky" /> Fully Insured</span>
            <span className="inline-flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-sky" /> Professional Drivers</span>
          </div>
        </div>

        {/* Full-width car + van banner under the heading */}
        <div className="mt-12 sm:mt-14 relative" data-testid="hero-banner-image">
          <div className="rounded-3xl overflow-hidden shadow-2xl ring-1 ring-white/20">
            <img src={IMAGES.heroCarVan} alt="StreamVans white van and car fleet for removals, van hire and vehicle transport" className="w-full h-[280px] sm:h-[420px] lg:h-[500px] object-cover" />
          </div>
          <div className="absolute -bottom-5 left-5 sm:left-8 bg-white rounded-xl shadow-card px-5 py-3 hidden sm:block">
            <div className="text-xs text-ink/50">Fleet ready</div>
            <div className="font-heading font-bold text-navy">Vans • Cars • Transporters</div>
          </div>
        </div>
      </div>
      <div className="absolute bottom-0 inset-x-0 leading-none">
        <svg viewBox="0 0 1440 80" className="w-full h-12 sm:h-16" preserveAspectRatio="none"><path fill="#ffffff" d="M0,40 C240,90 480,0 720,30 C960,60 1200,90 1440,40 L1440,80 L0,80 Z" /></svg>
      </div>
    </section>
  );
}
