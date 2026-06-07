import { CheckCircle2, CreditCard, Download, Loader2 } from "lucide-react";
import { BRAND, gbp } from "../../mock";

export default function StepConfirmation({ confirmed, paying, payOnline, downloadReceipt, reset }) {
  return (
    <div className="space-y-5 text-center" data-testid="booking-step-7">
      <div className="mx-auto h-16 w-16 rounded-full bg-emerald-50 flex items-center justify-center">
        <CheckCircle2 className="h-9 w-9 text-emerald-600" />
      </div>
      <div>
        <h3 className="font-heading font-bold text-2xl text-navy">Booking confirmed!</h3>
        <p className="mt-2 text-ink/70">Your booking reference is <strong className="text-brand" data-testid="confirmation-ref">{confirmed.id}</strong>. A confirmation email is on its way.</p>
      </div>
      <div className="rounded-xl bg-sky px-5 py-4 text-sm text-ink/80 text-left max-w-md mx-auto">
        <div className="flex justify-between py-1"><span>Status</span><strong>{confirmed.status}</strong></div>
        <div className="flex justify-between py-1"><span>Payment method</span><strong>{confirmed.paymentChoice}</strong></div>
        <div className="flex justify-between py-1"><span>Total</span><strong className="text-brand">{gbp(confirmed.total)}</strong></div>
      </div>
      <div className="flex flex-col items-center gap-3 max-w-md mx-auto">
        {confirmed.paymentChoice === "Pay online" && confirmed.paymentStatus !== "paid" && (
          <button data-testid="pay-online-btn" onClick={payOnline} disabled={paying} className="btn-shimmer w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-5 py-3.5 rounded-xl transition-colors shadow-brand">
            {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pay Online {gbp(confirmed.total)}
          </button>
        )}
        {confirmed.paymentChoice === "Bank transfer" && (
          <div className="w-full rounded-lg bg-slate-50 border border-slate-100 px-4 py-3 text-sm text-ink/80 text-left">
            <strong className="text-brand">Bank Transfer</strong>
            <p className="mt-1">{BRAND.bank.name} • Sort {BRAND.bank.sort} • Acc {BRAND.bank.account}<br />Reference: <strong>{confirmed.id}</strong></p>
          </div>
        )}
        <button data-testid="download-receipt-btn" onClick={() => downloadReceipt(confirmed)} className="w-full inline-flex items-center justify-center gap-2 border border-slate-200 text-ink font-semibold px-5 py-3.5 rounded-xl hover:bg-slate-50 transition-colors">
          <Download className="h-4 w-4" /> Download Receipt & Agreement
        </button>
        <button data-testid="book-another-btn" onClick={reset} className="text-sm text-brand font-semibold hover:underline">Make another booking</button>
      </div>
    </div>
  );
}
