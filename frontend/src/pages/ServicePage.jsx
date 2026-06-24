import { useParams, Link, Navigate } from "react-router-dom";
import { useState } from "react";
import { Check, ArrowRight, Phone, ShieldCheck, ChevronDown } from "lucide-react";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { findService } from "../content";
import { BUSINESS_INFO } from "../content";
import { getServiceFaqs } from "../seoData";
import QuoteForm from "../components/QuoteForm";

function ServiceFaqs({ slug, name }) {
  const faqs = getServiceFaqs(slug);
  const [open, setOpen] = useState(0);
  const jsonLd = {
    "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
  };
  return (
    <section className="py-16 sm:py-20 bg-slate-50" data-testid="service-faqs">
      <div className="max-w-3xl mx-auto px-4 sm:px-6">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <p className="text-bright font-semibold uppercase tracking-wider text-sm text-center">FAQs</p>
        <h2 className="mt-2 font-heading font-extrabold text-2xl sm:text-3xl text-navy text-center">{name} — frequently asked questions</h2>
        <div className="mt-10 space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className="bg-white rounded-xl border border-slate-100 shadow-card overflow-hidden" data-testid={`faq-${i}`}>
              <button onClick={() => setOpen(open === i ? -1 : i)} data-testid={`faq-q-${i}`} className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left">
                <span className="font-semibold text-navy text-sm sm:text-base">{f.q}</span>
                <ChevronDown className={`h-5 w-5 text-brand shrink-0 transition-transform ${open === i ? "rotate-180" : ""}`} />
              </button>
              {open === i && <p className="px-5 pb-4 -mt-1 text-sm text-ink/70" data-testid={`faq-a-${i}`}>{f.a}</p>}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function ServicePage({ slug: slugProp }) {
  const params = useParams();
  const slug = slugProp || params.slug;
  const service = findService(slug);
  useSeo(service?.seoTitle, service?.metaDescription, `/${slug}`);
  useReveal([slug]);
  if (!service) return <Navigate to="/" replace />;

  return (
    <>
      <section className="hero-gradient relative pt-36 pb-20 sm:pt-40 overflow-hidden">
        <div className="absolute -top-16 right-10 w-72 h-72 rounded-full bg-bright/20 blur-3xl" />
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 items-center relative">
          <div className="text-white">
            <nav className="text-xs text-white/70 mb-3"><Link to="/" className="hover:text-sky">Home</Link> / <span className="text-white">{service.nav}</span></nav>
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl lg:text-5xl leading-tight">{service.h1}</h1>
            <p className="mt-4 text-lg text-white/85 max-w-xl">{service.tagline}</p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/quote" className="btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand">Get Instant Quote <ArrowRight className="h-5 w-5" /></Link>
              <Link to="/book" className="inline-flex items-center gap-2 border border-white/40 text-white font-semibold px-6 py-3.5 rounded-xl hover:bg-white/10 transition-colors">Book Online</Link>
            </div>
          </div>
          <div className="rounded-2xl overflow-hidden shadow-2xl ring-1 ring-white/20">
            <img src={service.image} alt={service.h1} className="w-full h-[320px] object-cover" />
          </div>
        </div>
      </section>

      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-[1.4fr_1fr] gap-12">
          <div>
            <p className="text-ink/80 text-lg leading-relaxed reveal">{service.intro}</p>
            <div className="mt-10 grid sm:grid-cols-2 gap-5">
              {service.offerings.map((o, i) => (
                <div key={o.title} className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-5" style={{ transitionDelay: `${i * 60}ms` }}>
                  <div className="flex items-center gap-2"><span className="h-9 w-9 rounded-lg bg-sky flex items-center justify-center"><Check className="h-5 w-5 text-brand" /></span><h3 className="font-heading font-bold text-navy">{o.title}</h3></div>
                  <p className="mt-2 text-sm text-ink/70">{o.desc}</p>
                </div>
              ))}
            </div>
            <div className="mt-8 inline-flex items-center gap-2 rounded-xl bg-bright/10 border border-bright/20 px-5 py-3 text-sm text-ink/80"><ShieldCheck className="h-5 w-5 text-brand" /> Fully insured • professional drivers • {service.priceHint}</div>
          </div>
          <aside className="lg:sticky lg:top-28 self-start">
            <div className="reveal bg-sky rounded-2xl p-6">
              <h3 className="font-heading font-bold text-navy text-lg">Get a quick quote</h3>
              <p className="text-sm text-ink/70 mt-1 mb-4">No obligation — we’ll email you a price.</p>
              <QuoteForm compact />
              <a href={`tel:${BUSINESS_INFO.mobile.replace(/\s/g, "")}`} className="mt-4 w-full inline-flex items-center justify-center gap-2 border border-brand text-brand font-semibold px-5 py-3 rounded-xl hover:bg-brand hover:text-white transition-colors"><Phone className="h-4 w-4" /> Call {BUSINESS_INFO.mobile}</a>
            </div>
          </aside>
        </div>
      </section>

      <ServiceFaqs slug={slug} name={service.nav} />
    </>
  );
}
