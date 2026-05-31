import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "./ui/accordion";
import { ShieldCheck } from "lucide-react";
import { POLICIES, INSURANCE } from "../mock";

export default function Policies() {
  return (
    <section id="policies" className="section-soft py-20 sm:py-24">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Policies & Agreements</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Documents to accept before booking
          </h2>
          <p className="mt-4 text-ink/70">
            Clear, customer-friendly policies covering bookings, cancellations, rental
            agreements, insurance and your privacy.
          </p>
        </div>

        <div className="mt-12 grid lg:grid-cols-2 gap-10">
          <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
            <Accordion type="single" collapsible defaultValue="item-0" className="w-full">
              {POLICIES.map((p, i) => (
                <AccordionItem key={p.title} value={`item-${i}`}>
                  <AccordionTrigger className="text-left font-heading font-semibold text-navy hover:text-bright">
                    {p.title}
                  </AccordionTrigger>
                  <AccordionContent className="text-ink/70 leading-relaxed">
                    {p.body}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          </div>

          <div className="reveal space-y-5">
            <div className="flex items-center gap-3">
              <span className="h-11 w-11 rounded-xl bg-bright/10 flex items-center justify-center">
                <ShieldCheck className="h-6 w-6 text-brand" />
              </span>
              <h3 className="font-heading font-bold text-2xl text-navy">Fully insured cover</h3>
            </div>
            {INSURANCE.map((b) => (
              <div key={b.title} className="bg-white rounded-2xl border border-slate-100 shadow-card p-5">
                <h4 className="font-heading font-semibold text-brand">{b.title}</h4>
                <ul className="mt-2 space-y-1.5 text-sm text-ink/75 list-disc list-inside">
                  {b.items.map((it) => (<li key={it}>{it}</li>))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
