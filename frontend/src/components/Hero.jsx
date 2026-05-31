import { ArrowRight, BadgeCheck, ShieldCheck, Zap } from "lucide-react";
import { BRAND } from "../mock";

const FLEET = [
  { label: "Rental", detail: "1 Transit • 1 Luton • 1 Manual Car • 1 Automatic Car" },
  { label: "Removals", detail: "1 Transit Van • 1 Luton Van" },
  { label: "Logistics", detail: "1 Transit Van • 1 Luton Van" },
];

export default function Hero() {
  return (
    <section id="home" className="hero-gradient relative pt-32 pb-24 sm:pt-36 sm:pb-28 overflow-hidden">
      {/* soft floating shapes */}
      <div className="absolute -top-20 -right-24 w-96 h-96 rounded-full bg-bright/20 blur-3xl" />
      <div className="absolute bottom-0 -left-24 w-80 h-80 rounded-full bg-white/10 blur-3xl" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-center relative">
        <div className="text-white">
          <p className="inline-flex items-center gap-2 text-sky text-sm font-medium bg-white/10 px-3 py-1.5 rounded-full border border-white/15">
            {BRAND.base}
          </p>
          <h1 className="mt-5 font-heading font-extrabold text-4xl sm:text-5xl lg:text-6xl leading-[1.05]">
            Moving Made <span className="text-sky">Simple.</span>
          </h1>
          <p className="mt-5 text-lg text-white/85 max-w-xl">
            Reliable removals, logistics support, and vehicle rental with clear pricing,
            online booking, payment options and customer agreements.
          </p>

          <div className="mt-8 flex flex-wrap gap-4">
            <a
              href="#booking"
              className="btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand hover:shadow-lg transition-shadow"
            >
              Book a Service <ArrowRight className="h-5 w-5" />
            </a>
            <a
              href="#availability"
              className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/10 transition-colors"
            >
              Check Availability
            </a>
          </div>

          <div className="mt-9 flex flex-wrap gap-x-7 gap-y-3 text-sm text-white/90">
            <span className="inline-flex items-center gap-2"><Zap className="h-4 w-4 text-sky" /> Instant Quote</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-sky" /> Secure Booking</span>
            <span className="inline-flex items-center gap-2"><BadgeCheck className="h-4 w-4 text-sky" /> Fully Insured</span>
          </div>
        </div>

        <div className="relative">
          <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-8 animate-float">
            <h2 className="font-heading font-bold text-xl text-navy">Current Fleet Availability</h2>
            <div className="mt-5 space-y-3">
              {FLEET.map((f) => (
                <div key={f.label} className="flex flex-col rounded-xl bg-sky px-4 py-3">
                  <span className="font-semibold text-brand">{f.label}</span>
                  <span className="text-sm text-ink/70">{f.detail}</span>
                </div>
              ))}
            </div>
            <a
              href="#booking"
              className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-3.5 rounded-xl transition-colors"
            >
              Start Booking <ArrowRight className="h-5 w-5" />
            </a>
          </div>
        </div>
      </div>

      {/* wave divider */}
      <div className="absolute bottom-0 inset-x-0 leading-none">
        <svg viewBox="0 0 1440 80" className="w-full h-12 sm:h-16" preserveAspectRatio="none">
          <path fill="#ffffff" d="M0,40 C240,90 480,0 720,30 C960,60 1200,90 1440,40 L1440,80 L0,80 Z" />
        </svg>
      </div>
    </section>
  );
}
