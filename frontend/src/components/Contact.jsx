import { Phone, Mail, Globe, MapPin, MessageCircle, Building2 } from "lucide-react";
import { BRAND } from "../mock";
import { BUSINESS_INFO } from "../content";

export default function Contact() {
  return (
    <section id="contact" className="hero-gradient relative py-20 sm:py-24 overflow-hidden">
      <div className="absolute -top-16 right-10 w-72 h-72 rounded-full bg-bright/20 blur-3xl" />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-center relative">
        <div className="text-white">
          <p className="text-sky font-semibold uppercase tracking-wider text-sm">Ready to Book?</p>
          <h1 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl">Contact StreamVans Ltd</h1>
          <p className="mt-4 text-white/85 max-w-lg">
            Call, WhatsApp or book online for removals, logistics, van hire and vehicle
            transport services across Dundee, Scotland and the whole of the UK. Our team is
            on hand to answer questions, arrange same-day collections and help you choose the
            right service for your move.
          </p>
          <p className="mt-3 text-white/80 max-w-lg text-sm">
            Prefer to compare prices first? Get an instant online quote or post your job and
            receive competitive bids from verified StreamVans drivers. Every booking is fully
            insured, transparently priced and backed by our customer protection promise.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <a href={`tel:${BRAND.phone.replace(/\s/g, "")}`} className="btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand">
              <Phone className="h-5 w-5" /> {BRAND.phone}
            </a>
            <a href="#booking" className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/10 transition-colors">
              Book Online
            </a>
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-7 sm:p-8">
          <h3 className="font-heading font-bold text-xl text-navy">Get in touch</h3>
          <ul className="mt-5 space-y-4">
            <li className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><Phone className="h-5 w-5 text-brand" /></span>
              <div><div className="text-xs text-ink/50">Call</div><div className="font-semibold text-ink">{BUSINESS_INFO.phone}</div></div>
            </li>
            <li className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><MessageCircle className="h-5 w-5 text-brand" /></span>
              <div><div className="text-xs text-ink/50">WhatsApp</div><div className="font-semibold text-ink">{BUSINESS_INFO.whatsapp} | {BUSINESS_INFO.whatsapp2}</div></div>
            </li>
            <li className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><Mail className="h-5 w-5 text-brand" /></span>
              <div><div className="text-xs text-ink/50">Email</div><div className="font-semibold text-ink">{BRAND.email}</div></div>
            </li>
            <li className="flex items-center gap-3">
              <span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><Globe className="h-5 w-5 text-brand" /></span>
              <div><div className="text-xs text-ink/50">Website</div><div className="font-semibold text-ink">{BRAND.website}</div></div>
            </li>
            <li className="flex items-start gap-3">
              <span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center shrink-0"><MapPin className="h-5 w-5 text-brand" /></span>
              <div><div className="text-xs text-ink/50">Trading Address</div><div className="font-semibold text-ink">{BUSINESS_INFO.tradingAddress}</div></div>
            </li>
            <li className="flex items-start gap-3">
              <span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center shrink-0"><Building2 className="h-5 w-5 text-brand" /></span>
              <div><div className="text-xs text-ink/50">Registered Office (Company No. {BUSINESS_INFO.companyNumber})</div><div className="font-semibold text-ink">{BUSINESS_INFO.registeredAddress}</div></div>
            </li>
          </ul>
          <a
            href={`https://wa.me/${BRAND.whatsapp.replace(/[^0-9]/g, "")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-3.5 rounded-xl transition-colors"
          >
            <MessageCircle className="h-5 w-5" /> Message us on WhatsApp
          </a>
        </div>
      </div>
    </section>
  );
}
