import { useParams, Link, Navigate } from "react-router-dom";
import { MapPin, ArrowRight, Check, Phone } from "lucide-react";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { AREA_PAGES, findArea, SERVICES, BUSINESS_INFO } from "../content";
import { AREA_DETAILS } from "../seoData";
import { BRAND } from "../mock";
import SectionHeading from "../components/common/SectionHeading";

export function AreasIndex() {
  useSeo("Service Areas — Removals & Van Hire Across Scotland | StreamVans Ltd", "StreamVans covers Dundee, Perth, Angus, Fife, Edinburgh, Glasgow, Aberdeen and the whole UK for removals, logistics, van hire and vehicle transport.", "/areas");
  useReveal([]);
  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white text-center">
          <h1 className="font-heading font-extrabold text-4xl sm:text-5xl">Service Areas</h1>
          <p className="mt-4 text-white/85 max-w-2xl mx-auto">Removals, logistics, van hire and vehicle transport across Scotland and the UK — based in Dundee.</p>
        </div>
      </section>
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {AREA_PAGES.map((a, i) => (
            <Link key={a.slug} to={`/areas/${a.slug}`} className="card-lift reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 flex flex-col" style={{ transitionDelay: `${i * 60}ms` }}>
              <span className="inline-flex items-center gap-2 text-brand font-heading font-bold text-lg"><MapPin className="h-5 w-5 text-bright" /> {a.name}</span>
              <p className="mt-2 text-sm text-ink/70 flex-1">{a.blurb}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-bright">View {a.name} services <ArrowRight className="h-4 w-4" /></span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

export function AreaDetail() {
  const { slug } = useParams();
  const area = findArea(slug);
  const detail = AREA_DETAILS[slug];
  useSeo(area ? `Removals, Van Hire & Logistics ${area.name} | StreamVans Ltd` : "", area ? `Professional removals, van hire, logistics and vehicle transport in ${area.name}. ${detail ? detail.intro.slice(0, 110) : "Affordable, insured and reliable — book online with StreamVans Ltd."}` : "", `/areas/${slug}`);
  useReveal([slug]);
  if (!area) return <Navigate to="/areas" replace />;
  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white">
          <nav className="text-xs text-white/70 mb-3"><Link to="/areas" className="hover:text-sky">Areas</Link> / <span className="text-white">{area.name}</span></nav>
          <h1 className="font-heading font-extrabold text-3xl sm:text-5xl">{detail?.label || `Removals & Transport in ${area.name}`}</h1>
          <p className="mt-4 text-white/85 max-w-2xl">{detail?.intro || area.blurb}</p>
        </div>
      </section>
      {detail && (
        <section className="py-14 bg-slate-50" data-testid="area-local-knowledge">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid md:grid-cols-2 lg:grid-cols-4 gap-5">
            {detail.universities?.length > 0 && (
              <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-5">
                <h3 className="font-heading font-bold text-navy text-sm uppercase tracking-wide">Universities</h3>
                <ul className="mt-3 space-y-1.5">{detail.universities.map((u) => (<li key={u} className="flex items-start gap-2 text-sm text-ink/70"><Check className="h-4 w-4 text-bright shrink-0 mt-0.5" /> {u}</li>))}</ul>
              </div>
            )}
            <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-5">
              <h3 className="font-heading font-bold text-navy text-sm uppercase tracking-wide">Areas we cover</h3>
              <ul className="mt-3 space-y-1.5">{detail.neighbourhoods.map((n) => (<li key={n} className="flex items-start gap-2 text-sm text-ink/70"><MapPin className="h-4 w-4 text-bright shrink-0 mt-0.5" /> {n}</li>))}</ul>
            </div>
            <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-5">
              <h3 className="font-heading font-bold text-navy text-sm uppercase tracking-wide">Parking & access</h3>
              <p className="mt-3 text-sm text-ink/70">{detail.access}</p>
            </div>
            <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-5">
              <h3 className="font-heading font-bold text-navy text-sm uppercase tracking-wide">Popular routes</h3>
              <ul className="mt-3 space-y-1.5">{detail.routes.map((r) => (<li key={r} className="flex items-start gap-2 text-sm text-ink/70"><ArrowRight className="h-4 w-4 text-bright shrink-0 mt-0.5" /> {r}</li>))}</ul>
            </div>
          </div>
        </section>
      )}
      <section className="py-14 bg-white" data-testid="area-seo-content">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-4 text-ink/75 leading-relaxed reveal">
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-navy">Removals, van hire &amp; logistics in {area.name}</h2>
          <p>Looking for reliable removals, van hire or logistics in {area.name}? StreamVans connects you with fully insured, professionally vetted drivers and removal crews covering {area.name} and the surrounding area. Whether you're moving a single item, a one-bedroom flat or a full family home, you can get an instant online quote or post your job and let our verified drivers bid for it — so you always get a competitive price.</p>
          <p>Every StreamVans move in {area.name} is backed by Goods in Transit and Public Liability insurance, transparent pricing with no hidden fees, and live tracking once your driver is on the way. Our crews are used to stairs, tight access and long carries, and can dismantle and reassemble beds, wardrobes and flat-pack furniture on request.</p>
          <p>As well as house and flat removals, we offer same-day single-item delivery, business and multi-drop logistics, vehicle transport and self-drive van hire throughout {area.name}. Book online in minutes, pay securely by card, Apple Pay, Google Pay or bank transfer, and our team will confirm your {area.name} booking and keep you updated every step of the way.</p>
        </div>
      </section>
      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-[1.4fr_1fr] gap-12">
          <div>
            <SectionHeading center={false} eyebrow={`${area.name} Services`} title={`What we offer in ${area.name}`} />
            <div className="mt-8 grid sm:grid-cols-2 gap-4">
              {SERVICES.map((s) => (
                <Link key={s.slug} to={`/${s.slug}`} className="reveal flex items-center justify-between bg-white border border-slate-100 shadow-card rounded-xl px-4 py-3.5 hover:border-bright transition-colors">
                  <span className="text-sm font-medium text-navy">{s.nav} {area.name}</span>
                  <ArrowRight className="h-4 w-4 text-bright" />
                </Link>
              ))}
            </div>
            <ul className="mt-8 grid sm:grid-cols-2 gap-2.5">
              {[`House removals ${area.name}`, `Van hire ${area.name}`, `Logistics services ${area.name}`, `Vehicle transport ${area.name}`].map((t) => (
                <li key={t} className="flex items-center gap-2 text-sm text-ink/75"><Check className="h-4 w-4 text-bright" /> {t}</li>
              ))}
            </ul>
          </div>
          <aside className="lg:sticky lg:top-28 self-start reveal">
            <div className="rounded-2xl overflow-hidden shadow-card bg-white p-3"><img src={BRAND.ukMap} alt={`StreamVans coverage including ${area.name}`} className="w-full rounded-xl" loading="lazy" /></div>
            <div className="mt-5 bg-sky rounded-2xl p-6 text-center">
              <h3 className="font-heading font-bold text-navy">Book in {area.name} today</h3>
              <Link to="/quote" className="mt-4 w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-3 rounded-xl transition-colors">Get a Quote</Link>
              <a href={`tel:${BUSINESS_INFO.mobile.replace(/\s/g, "")}`} className="mt-2 w-full inline-flex items-center justify-center gap-2 border border-brand text-brand font-semibold px-5 py-3 rounded-xl hover:bg-brand hover:text-white transition-colors"><Phone className="h-4 w-4" /> {BUSINESS_INFO.mobile}</a>
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
