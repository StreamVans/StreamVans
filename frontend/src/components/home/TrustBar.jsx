import { Check } from "lucide-react";
import { TRUST_BAR } from "../../content";

export default function TrustBar() {
  return (
    <section className="border-y border-slate-200 bg-slate-50" data-testid="trust-bar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-center gap-x-7 gap-y-2.5">
        {TRUST_BAR.map((t) => (
          <span key={t} className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-ink/70">
            <Check className="h-3.5 w-3.5 text-emerald-600" /> {t}
          </span>
        ))}
      </div>
    </section>
  );
}
