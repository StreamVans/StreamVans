import { Check, X, Minus } from "lucide-react";
import { COMPARISON } from "../../content";
import SectionHeading from "../common/SectionHeading";

const Cell = ({ value }) => {
  if (value === true) return <Check className="h-5 w-5 text-emerald-600 mx-auto" />;
  if (value === false) return <X className="h-5 w-5 text-red-400 mx-auto" />;
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-ink/50">
      <Minus className="h-3.5 w-3.5" /> {value === "varies" ? "Varies" : "Limited"}
    </span>
  );
};

export default function WhyChooseUs() {
  return (
    <section className="py-20 sm:py-24 bg-white" data-testid="why-streamvans">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Why StreamVans" title="Built for trust, transparency and choice" subtitle="See how a modern transport marketplace compares with a traditional transport company." />
        <div className="mt-12 overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-sm" data-testid="comparison-table">
            <thead>
              <tr className="bg-navy text-white">
                <th className="text-left font-semibold px-5 py-4">Feature</th>
                <th className="font-heading font-bold px-4 py-4 w-32 text-center bg-brand">StreamVans</th>
                <th className="font-medium px-4 py-4 w-40 text-center text-white/70">Traditional Companies</th>
              </tr>
            </thead>
            <tbody>
              {COMPARISON.map((row, i) => (
                <tr key={row.feature} className={i % 2 ? "bg-slate-50" : "bg-white"} data-testid={`comparison-row-${i}`}>
                  <td className="px-5 py-3.5 font-medium text-ink/80 border-t border-slate-100">{row.feature}</td>
                  <td className="px-4 py-3.5 text-center border-t border-slate-100 bg-emerald-50/40"><Cell value={row.streamvans} /></td>
                  <td className="px-4 py-3.5 text-center border-t border-slate-100"><Cell value={row.traditional} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
