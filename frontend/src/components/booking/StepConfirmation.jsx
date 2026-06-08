import { useState } from "react";
import { CheckCircle2, CreditCard, Download, Loader2, Wallet } from "lucide-react";
import { BRAND, gbp } from "../../mock";

const round2 = (n) => Math.round(n * 100) / 100;

function PayOnlineOptions({ total, paying, payOnline }) {
  const deposit = round2(total * 0.3);
  const [mode, setMode] = useState("full"); // full | deposit | custom
  const [custom, setCustom] = useState(deposit.toFixed(2));

  const customVal = parseFloat(custom);
  const customValid = !isNaN(customVal) && customVal >= deposit - 0.001 && customVal <= total + 0.001;

  const amountByMode = { full: total, deposit, custom: customVal };
  const amount = amountByMode[mode];
  const canPay = mode !== "custom" || customValid;

  const options = [
    { v: "full", label: "Pay full amount", desc: "Settle the booking in full now", value: total },
    { v: "deposit", label: "Pay 30% deposit", desc: "Secure your booking, balance on-site", value: deposit },
    { v: "custom", label: "Pay a custom amount", desc: `Min ${gbp(deposit)} • Max ${gbp(total)}`, value: null },
  ];

  return (
    <div className="w-full rounded-xl border border-slate-200 p-4 text-left" data-testid="pay-online-options">
      <div className="flex items-center gap-2 text-navy font-semibold text-sm mb-3">
        <Wallet className="h-4 w-4 text-brand" /> Choose how much to pay online
      </div>
      <div className="space-y-2">
        {options.map((o) => (
          <label
            key={o.v}
            data-testid={`pay-mode-${o.v}`}
            className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${
              mode === o.v ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"
            }`}
          >
            <input
              type="radio"
              name="payMode"
              className="accent-brand"
              checked={mode === o.v}
              onChange={() => setMode(o.v)}
            />
            <span className="flex-1">
              <span className="block text-sm font-medium text-ink">{o.label}</span>
              <span className="block text-xs text-ink/60">{o.desc}</span>
            </span>
            {o.value != null && <span className="text-sm font-semibold text-brand whitespace-nowrap">{gbp(o.value)}</span>}
          </label>
        ))}
      </div>

      {mode === "custom" && (
        <div className="mt-3">
          <div className="flex items-center gap-2">
            <span className="text-ink/70 font-semibold">£</span>
            <input
              type="number"
              step="0.01"
              min={deposit}
              max={total}
              value={custom}
              onChange={(e) => setCustom(e.target.value)}
              data-testid="pay-custom-input"
              className={`w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2 ${
                customValid ? "border-slate-200 focus:ring-bright/40" : "border-red-300 focus:ring-red-200"
              }`}
              placeholder={deposit.toFixed(2)}
            />
          </div>
          {!customValid && (
            <p className="mt-1.5 text-xs text-red-600" data-testid="pay-custom-error">
              Enter an amount between {gbp(deposit)} (30% deposit) and {gbp(total)}.
            </p>
          )}
        </div>
      )}

      <button
        data-testid="pay-online-btn"
        onClick={() => payOnline(mode === "full" ? null : round2(amount), mode)}
        disabled={paying || !canPay}
        className="btn-shimmer mt-4 w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold px-5 py-3.5 rounded-xl transition-colors shadow-brand"
      >
        {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />}
        {canPay ? `Pay ${gbp(amount)} Online` : "Enter a valid amount"}
      </button>
    </div>
  );
}

export default function StepConfirmation({ confirmed, paying, payOnline, downloadReceipt, reset }) {
  const showPay = confirmed.paymentChoice === "Pay online" && !["paid", "deposit_paid"].includes(confirmed.paymentStatus);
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
        {showPay && <PayOnlineOptions total={confirmed.total} paying={paying} payOnline={payOnline} />}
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
