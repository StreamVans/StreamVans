import { gbp } from "../../mock";
import { ReviewRow } from "./bookingShared";

export default function StepReview({ form, pkg, quote, vat, total }) {
  return (
    <div className="space-y-5" data-testid="booking-step-5">
      <h3 className="font-heading font-bold text-xl text-navy">5. Review your booking</h3>
      <div className="rounded-xl border border-slate-100 bg-slate-50 p-5 text-sm">
        <ReviewRow label="Service" value={`${form.category} — ${pkg?.name || ""}`} />
        <ReviewRow label="Pickup" value={form.pickup} />
        <ReviewRow label="Drop-off" value={form.dropoff} />
        <ReviewRow label="Date & Slot" value={`${form.bookingDate} • ${form.timeSlot}`} />
        <ReviewRow label="Name" value={form.customerName} />
        <ReviewRow label="Email" value={form.email} />
        <ReviewRow label="Phone" value={form.phone} />
        <ReviewRow label="Notes" value={form.notes} />
      </div>
      <div className="rounded-xl border border-slate-100 p-5 text-sm">
        {quote.breakdown.map((b, i) => (
          <div key={`${b.label}-${i}`} className="flex justify-between gap-3 py-1">
            <span className="text-ink/70">{b.label}</span>
            <span className="font-medium text-ink whitespace-nowrap">{gbp(b.amount)}</span>
          </div>
        ))}
        <div className="mt-2 pt-2 border-t border-slate-100 flex justify-between"><span className="text-ink/70">VAT @ 20%</span><strong>{gbp(vat)}</strong></div>
        <div className="mt-1 flex justify-between items-center"><span className="font-heading font-semibold text-navy">Total to Pay</span><strong className="font-heading text-xl text-brand">{gbp(total)}</strong></div>
      </div>
    </div>
  );
}
