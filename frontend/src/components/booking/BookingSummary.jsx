import { gbp } from "../../mock";

export default function BookingSummary({ pkg, quote, vat, total }) {
  return (
    <aside className="reveal lg:sticky lg:top-24 bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-7" data-testid="booking-summary">
      <h3 className="font-heading font-bold text-lg text-navy">Booking Summary</h3>
      {pkg ? (
        <>
          <div className="mt-4 space-y-2 text-sm">
            {quote.breakdown.length === 0 && <p className="text-ink/50">Add service details to see your quote.</p>}
            {quote.breakdown.map((b, i) => (
              <div key={`${b.label}-${i}`} className="flex justify-between gap-3">
                <span className="text-ink/70">{b.label}</span>
                <span className="font-medium text-ink whitespace-nowrap">{gbp(b.amount)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 border-t border-slate-100 pt-4 space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-ink/70">Subtotal excl. VAT</span><strong className="text-ink">{gbp(quote.subtotal)}</strong></div>
            <div className="flex justify-between"><span className="text-ink/70">VAT at 20%</span><strong className="text-ink">{gbp(vat)}</strong></div>
            <div className="flex justify-between items-center pt-2 border-t border-slate-100">
              <span className="font-heading font-semibold text-navy">Total to Pay</span>
              <strong className="font-heading text-2xl text-brand" data-testid="summary-total">{gbp(total)}</strong>
            </div>
          </div>
        </>
      ) : (
        <p className="mt-4 text-sm text-ink/50">Select a service to see your quote.</p>
      )}
      <p className="mt-5 text-xs text-ink/50">
        VAT is calculated automatically. Availability is checked live and a downloadable
        receipt & agreement is generated once you confirm.
      </p>
    </aside>
  );
}
