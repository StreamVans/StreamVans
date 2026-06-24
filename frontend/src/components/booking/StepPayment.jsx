import { CreditCard, Building2, MapPin } from "lucide-react";
import { BRAND } from "../../mock";

const PAYMENT_OPTIONS = [
  { v: "Pay online", icon: CreditCard, label: "Pay online by card (Stripe)" },
  { v: "Bank transfer", icon: Building2, label: "Pay by bank transfer" },
  { v: "Pay on site", icon: MapPin, label: "Pay on site / staff to confirm" },
];

const POLICIES = [
  ["termsAccepted", "I have read and accept the StreamVans Terms & Conditions."],
  ["privacyAccepted", "I consent to StreamVans processing my booking data under the Privacy Notice."],
  ["insuranceAccepted", "I understand the insurance, excess, mileage, cancellation and damage terms."],
  ["accuracyAccepted", "I confirm the booking details and declared goods information are accurate."],
];

export default function StepPayment({ form, set }) {
  return (
    <div className="space-y-5" data-testid="booking-step-6">
      <h3 className="font-heading font-bold text-xl text-navy">6. Payment & agreement</h3>
      <fieldset className="rounded-xl border border-slate-200 p-5">
        <legend className="px-2 text-sm font-semibold text-navy">Payment Choice</legend>
        <div className="space-y-2.5">
          {PAYMENT_OPTIONS.map((opt) => (
            <label key={opt.v} data-testid={`payment-choice-${opt.v.replace(/\s/g, "-").toLowerCase()}`}
              className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${form.paymentChoice === opt.v ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"}`}>
              <input type="radio" name="paymentChoice" className="accent-brand" checked={form.paymentChoice === opt.v} onChange={() => set("paymentChoice", opt.v)} />
              <opt.icon className="h-4 w-4 text-brand" />
              <span className="text-sm text-ink">{opt.label}</span>
            </label>
          ))}
        </div>
        {form.paymentChoice === "Pay online" && (
          <div className="mt-3 rounded-lg bg-sky px-4 py-3 text-sm text-ink/80" data-testid="card-pay-note">
            <strong className="text-brand">Card, Apple Pay & Google Pay</strong>
            <p className="mt-1">Pay securely via Stripe Checkout — debit/credit card, <strong>Apple Pay</strong> and <strong>Google Pay</strong> are all supported. You can pay in full or a 30% deposit.</p>
          </div>
        )}
        {form.paymentChoice === "Bank transfer" && (
          <div className="mt-3 rounded-lg bg-sky px-4 py-3 text-sm text-ink/80">
            <strong className="text-brand">Bank Transfer Details</strong>
            <p className="mt-1">Account Name: {BRAND.bank.name}<br />Sort Code: {BRAND.bank.sort}<br />Account Number: {BRAND.bank.account}<br />Reference: use your Booking ID after submission.</p>
          </div>
        )}
      </fieldset>

      <fieldset className="rounded-xl border border-slate-200 p-5">
        <legend className="px-2 text-sm font-semibold text-navy">Policies & Agreement Acceptance</legend>
        <div className="space-y-2.5 text-sm text-ink/80">
          {POLICIES.map(([k, label]) => (
            <label key={k} data-testid={`agree-${k}`} className="flex items-start gap-3 cursor-pointer">
              <input type="checkbox" className="mt-0.5 accent-brand h-4 w-4" checked={form[k]} onChange={(e) => set(k, e.target.checked)} />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  );
}
