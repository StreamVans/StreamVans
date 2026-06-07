import { Link } from "react-router-dom";
import { MapPin, ArrowRight } from "lucide-react";
import { AREA_PAGES } from "../../content";
import { BRAND } from "../../mock";
import SectionHeading from "../common/SectionHeading";

export default function ServiceAreasSection() {
  return (
    <section className="section-soft py-20 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-center">
        <div className="reveal">
          <SectionHeading eyebrow="Service Areas" title="Based in Dundee, serving all of the UK" center={false} subtitle="From local Dundee moves to long-distance removals and logistics across Scotland, England and Wales." />
          <div className="mt-7 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {AREA_PAGES.map((a) => (
              <Link key={a.slug} to={`/areas/${a.slug}`} className="group flex items-center justify-between bg-white border border-slate-100 shadow-card rounded-xl px-4 py-3 hover:border-bright transition-colors">
                <span className="inline-flex items-center gap-2 text-sm font-medium text-navy"><MapPin className="h-4 w-4 text-bright" /> {a.name}</span>
                <ArrowRight className="h-4 w-4 text-ink/30 group-hover:text-bright group-hover:translate-x-0.5 transition-all" />
              </Link>
            ))}
          </div>
        </div>
        <div className="reveal flex justify-center">
          <div className="rounded-2xl overflow-hidden shadow-card bg-white p-3 max-w-md">
            <img src={BRAND.ukMap} alt="StreamVans UK coverage map" className="w-full rounded-xl" loading="lazy" />
          </div>
        </div>
      </div>
    </section>
  );
}
