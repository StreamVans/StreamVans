import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { Phone, Mail, MessageCircle } from "lucide-react";
import QuoteForm from "../components/QuoteForm";
import SectionHeading from "../components/common/SectionHeading";
import { BUSINESS_INFO } from "../content";

export default function QuotePage() {
  useSeo("Get a Free Quote | StreamVans Ltd", "Get a free, no-obligation quote for removals, logistics, van hire, vehicle transport or driving school car rental from StreamVans Ltd, Dundee.", "/quote");
  useReveal([]);
  return (
    <section className="pt-32 pb-20 section-soft min-h-screen">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <SectionHeading as="h1" eyebrow="Free Quote" title="Get your instant quote" subtitle="Fill in a few details and we'll email a tailored, no-obligation quote to you." />
        <div className="mt-10 grid lg:grid-cols-[1.5fr_1fr] gap-8 items-start">
          <div className="reveal"><QuoteForm /></div>
          <aside className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6">
            <h3 className="font-heading font-bold text-navy text-lg">Prefer to talk?</h3>
            <ul className="mt-4 space-y-3">
              <li><a href={`tel:${BUSINESS_INFO.mobile.replace(/\s/g, "")}`} className="flex items-center gap-3"><span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><Phone className="h-5 w-5 text-brand" /></span><div><div className="text-xs text-ink/50">Call / Text</div><div className="font-semibold text-ink">{BUSINESS_INFO.mobile}</div></div></a></li>
              <li><a href={`mailto:${BUSINESS_INFO.email}`} className="flex items-center gap-3"><span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><Mail className="h-5 w-5 text-brand" /></span><div><div className="text-xs text-ink/50">Email</div><div className="font-semibold text-ink">{BUSINESS_INFO.email}</div></div></a></li>
              <li><a href={`https://wa.me/${BUSINESS_INFO.whatsapp.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3"><span className="h-10 w-10 rounded-lg bg-sky flex items-center justify-center"><MessageCircle className="h-5 w-5 text-brand" /></span><div><div className="text-xs text-ink/50">WhatsApp</div><div className="font-semibold text-ink">Message us</div></div></a></li>
            </ul>
          </aside>
        </div>
      </div>
    </section>
  );
}
