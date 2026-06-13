import { Link } from "react-router-dom";
import { Target, Eye, ShieldCheck, ArrowRight, Check } from "lucide-react";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import MeetDirector from "../components/home/MeetDirector";
import VideoAd from "../components/home/VideoAd";
import { IMAGES, TRUST_BADGES, BUSINESS_INFO } from "../content";

export default function About() {
  useSeo("About StreamVans Ltd | Removals & Logistics Scotland", "Learn about StreamVans Ltd — professional removals, logistics, vehicle transport, van hire and driving school vehicle rental across Scotland and the UK.", "/about");
  useReveal([]);
  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white">
          <h1 className="font-heading font-extrabold text-4xl sm:text-5xl">About StreamVans Ltd</h1>
          <p className="mt-4 text-white/85 max-w-2xl">Reliable, affordable and customer-focused transport solutions across Scotland and the UK.</p>
        </div>
      </section>
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-center">
          <div className="reveal">
            <p className="text-ink/80 text-lg leading-relaxed">StreamVans Ltd provides professional removals, logistics, vehicle transport, van hire and driving school vehicle rental services throughout Scotland and the UK.</p>
            <div className="mt-8 space-y-5">
              <div className="flex gap-4"><span className="h-11 w-11 rounded-xl bg-sky flex items-center justify-center shrink-0"><Target className="h-6 w-6 text-brand" /></span><div><h3 className="font-heading font-bold text-navy">Our Mission</h3><p className="text-sm text-ink/70 mt-1">To deliver reliable, affordable and customer-focused transportation solutions while maintaining the highest standards of safety, professionalism and customer service.</p></div></div>
              <div className="flex gap-4"><span className="h-11 w-11 rounded-xl bg-sky flex items-center justify-center shrink-0"><Eye className="h-6 w-6 text-brand" /></span><div><h3 className="font-heading font-bold text-navy">Our Vision</h3><p className="text-sm text-ink/70 mt-1">To become one of Scotland’s most trusted transport and logistics providers.</p></div></div>
            </div>
            <Link to="/quote" className="mt-8 inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">Get a Quote <ArrowRight className="h-5 w-5" /></Link>
          </div>
          <div className="reveal rounded-2xl overflow-hidden shadow-card"><img src={IMAGES.moversLoading} alt="StreamVans professional movers" className="w-full h-[420px] object-cover" /></div>
        </div>
      </section>
      <MeetDirector />
      <section className="section-soft py-16 sm:py-20" data-testid="vision-statement">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <p className="text-bright font-semibold uppercase tracking-[0.2em] text-xs">Our Vision</p>
          <blockquote className="mt-4 font-heading font-bold text-2xl sm:text-3xl text-navy leading-snug">
            “To build the UK's most trusted transport marketplace by connecting customers with reliable, verified and professional transport providers — while creating opportunities for drivers and logistics businesses.”
          </blockquote>
          <Link to="/revenue-model" className="mt-7 inline-flex items-center gap-2 text-bright font-semibold hover:gap-3 transition-all">See how StreamVans works <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </section>
      <VideoAd />
      <section className="section-soft py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 reveal">
            {TRUST_BADGES.map((b) => (<div key={b} className="bg-white rounded-xl border border-slate-100 shadow-card p-5 flex items-center gap-3"><ShieldCheck className="h-6 w-6 text-bright" /><span className="font-medium text-navy text-sm">{b}</span></div>))}
          </div>
          <div className="mt-8 text-center text-sm text-ink/60 reveal">
            <p>{BUSINESS_INFO.name} • Company No: {BUSINESS_INFO.companyNumber} • {BUSINESS_INFO.registeredAddress}</p>
          </div>
        </div>
      </section>
    </>
  );
}
