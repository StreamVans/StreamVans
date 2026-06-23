import { useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Send, Loader2, CheckCircle2, ArrowRight, Calculator } from "lucide-react";
import axios from "axios";
import { CATEGORIES, getPackages, findPackage, computeQuote, VAT_RATE, gbp } from "../mock";
import DynamicFields from "./booking/DynamicFields";
import { buildFields } from "./booking/bookingHelpers";
import VehiclePreview from "./common/VehiclePreview";
import { isValidEmail, isValidUKPhone, isValidUKPostcode, sanitizeEmail, sanitizePhone, sanitizePostcode } from "../lib/validators";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 transition-shadow";
const errCls = "rounded-lg border border-red-400 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-red-500 focus:ring-2 focus:ring-red-400/20 transition-shadow";

const firstPkgId = (cat) => getPackages(cat)[0]?.id || "";
const EMPTY = {
  name: "", email: "", phone: "", pickupPostcode: "", deliveryPostcode: "", date: "", description: "",
  category: CATEGORIES[0], packageId: firstPkgId(CATEGORIES[0]),
  rentalPeriod: "Daily", quantity: 1, excessWaiver: false, extraMiles: "",
  hours: "", miles: "", days: 1, months: 3, extraDrops: "", stairs: "",
};

export default function QuoteForm({ compact = false }) {
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setCategory = (cat) => setForm((f) => ({ ...f, category: cat, packageId: firstPkgId(cat) }));

  const packages = getPackages(form.category);
  const pkg = findPackage(form.category, form.packageId);
  const quote = computeQuote(pkg, buildFields(form));
  const vat = +(quote.subtotal * VAT_RATE).toFixed(2);
  const total = +(quote.subtotal + vat).toFixed(2);

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidEmail(form.email)) { toast.error("Please enter a valid email address (e.g. name@email.com)."); return; }
    if (!isValidUKPhone(form.phone)) { toast.error("Please enter a valid UK phone number (e.g. 07123 456789)."); return; }
    if (form.pickupPostcode && !isValidUKPostcode(form.pickupPostcode)) { toast.error("Please enter a valid UK pickup postcode (e.g. DD1 1AA)."); return; }
    if (form.deliveryPostcode && !isValidUKPostcode(form.deliveryPostcode)) { toast.error("Please enter a valid UK delivery postcode (e.g. EH1 1AA)."); return; }
    setSending(true);
    const estimate = pkg
      ? [
          `--- Instant estimate ---`,
          `Service: ${form.category} — ${pkg.name}`,
          ...quote.breakdown.map((b) => `${b.label}: ${gbp(b.amount)}`),
          `Subtotal (excl. VAT): ${gbp(quote.subtotal)}`,
          `VAT @ 20%: ${gbp(vat)}`,
          `Estimated total: ${gbp(total)}`,
        ].join("\n")
      : "";
    const payload = {
      name: form.name, email: form.email, phone: form.phone,
      pickupPostcode: form.pickupPostcode, deliveryPostcode: form.deliveryPostcode, date: form.date,
      serviceType: pkg ? `${form.category} — ${pkg.name}` : form.category,
      description: [form.description, estimate].filter(Boolean).join("\n\n"),
    };
    try {
      await axios.post(`${API}/quote-request`, payload);
      setDone(true);
      toast.success("Quote request sent!", { description: "We'll email you a confirmed quote shortly." });
    } catch (err) {
      toast.error("Could not send your request. Please call or WhatsApp us.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-8 text-center" data-testid="quote-done">
        <div className="h-14 w-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto"><CheckCircle2 className="h-8 w-8 text-emerald-600" /></div>
        <h3 className="mt-4 font-heading font-bold text-xl text-navy">Thank you, {form.name.split(" ")[0] || "there"}!</h3>
        <p className="mt-2 text-sm text-ink/70">Your request{pkg ? <> (estimated <strong className="text-brand">{gbp(total)}</strong> incl. VAT)</> : ""} has been received. We&apos;ll email a confirmed quote to <strong>{form.email}</strong> shortly.</p>
        <div className="mt-5 flex flex-col items-center gap-3">
          <Link to="/book" data-testid="quote-book-now" className="btn-shimmer inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-3 rounded-xl transition-colors shadow-brand">Book this online <ArrowRight className="h-4 w-4" /></Link>
          <button onClick={() => { setForm(EMPTY); setDone(false); }} className="text-sm font-semibold text-bright hover:underline">New quote</button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8" data-testid="quote-form">
      {/* Service & live pricing — same engine as online booking */}
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Service Category
          <select data-testid="quote-category" className={inputCls} value={form.category} onChange={(e) => setCategory(e.target.value)}>
            {CATEGORIES.map((c) => (<option key={c}>{c}</option>))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Package
          <select data-testid="quote-package" className={inputCls} value={form.packageId} onChange={(e) => set("packageId", e.target.value)}>
            {packages.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
          </select>
        </label>
      </div>

      <VehiclePreview pkg={pkg} className="mt-4" />

      <div className="mt-4">
        <DynamicFields pkg={pkg} form={form} set={set} />
      </div>

      {/* Live estimate panel */}
      <div className="mt-4 rounded-xl border border-slate-200 bg-sky/60 p-5" data-testid="quote-estimate">
        <div className="flex items-center gap-2 text-navy font-semibold text-sm"><Calculator className="h-4 w-4 text-brand" /> Your instant estimate</div>
        <div className="mt-3 space-y-1.5 text-sm">
          {quote.breakdown.length === 0 && <p className="text-ink/50">Select a package and details to see your price.</p>}
          {quote.breakdown.map((b, i) => (
            <div key={`${b.label}-${i}`} className="flex justify-between gap-3">
              <span className="text-ink/70">{b.label}</span>
              <span className="font-medium text-ink whitespace-nowrap">{gbp(b.amount)}</span>
            </div>
          ))}
        </div>
        <div className="mt-3 border-t border-slate-200 pt-3 space-y-1.5 text-sm">
          <div className="flex justify-between"><span className="text-ink/70">Subtotal excl. VAT</span><strong className="text-ink">{gbp(quote.subtotal)}</strong></div>
          <div className="flex justify-between"><span className="text-ink/70">VAT at 20%</span><strong className="text-ink">{gbp(vat)}</strong></div>
          <div className="flex justify-between items-center pt-2 border-t border-slate-200">
            <span className="font-heading font-semibold text-navy">Estimated Total</span>
            <strong className="font-heading text-2xl text-brand" data-testid="quote-total">{gbp(total)}</strong>
          </div>
        </div>
        <p className="mt-2 text-xs text-ink/50">Indicative estimate. Final quote confirmed by our team. VAT included above.</p>
      </div>

      {/* Contact details */}
      <div className="mt-5 grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Full Name<input required data-testid="quote-name" className={inputCls} placeholder="Your name" value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Email<input required type="email" data-testid="quote-email" className={form.email && !isValidEmail(form.email) ? errCls : inputCls} placeholder="you@email.com" value={form.email} onChange={(e) => set("email", sanitizeEmail(e.target.value))} />
          {form.email && !isValidEmail(form.email) && <span data-testid="quote-email-error" className="text-xs text-red-500">Enter a valid email address.</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Phone<input required inputMode="tel" data-testid="quote-phone" className={form.phone && !isValidUKPhone(form.phone) ? errCls : inputCls} placeholder="07123 456789" value={form.phone} onChange={(e) => set("phone", sanitizePhone(e.target.value))} />
          {form.phone && !isValidUKPhone(form.phone) && <span data-testid="quote-phone-error" className="text-xs text-red-500">Enter a valid UK phone number.</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Preferred Date<input type="date" data-testid="quote-date" className={inputCls} value={form.date} onChange={(e) => set("date", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Pickup Postcode<input data-testid="quote-pickup-postcode" className={form.pickupPostcode && !isValidUKPostcode(form.pickupPostcode) ? errCls : inputCls} placeholder="e.g. DD1 1AA" value={form.pickupPostcode} onChange={(e) => set("pickupPostcode", sanitizePostcode(e.target.value))} />
          {form.pickupPostcode && !isValidUKPostcode(form.pickupPostcode) && <span data-testid="quote-pickup-error" className="text-xs text-red-500">Enter a valid UK postcode.</span>}
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Delivery Postcode<input data-testid="quote-delivery-postcode" className={form.deliveryPostcode && !isValidUKPostcode(form.deliveryPostcode) ? errCls : inputCls} placeholder="e.g. EH1 1AA" value={form.deliveryPostcode} onChange={(e) => set("deliveryPostcode", sanitizePostcode(e.target.value))} />
          {form.deliveryPostcode && !isValidUKPostcode(form.deliveryPostcode) && <span data-testid="quote-delivery-error" className="text-xs text-red-500">Enter a valid UK postcode.</span>}
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink mt-4">Description<textarea rows={compact ? 2 : 3} className={inputCls} placeholder="Tell us what you need moving / transporting..." value={form.description} onChange={(e) => set("description", e.target.value)} /></label>

      <div className="mt-5 flex flex-col sm:flex-row gap-3">
        <button type="submit" disabled={sending} data-testid="quote-submit" className="btn-shimmer flex-1 inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">
          {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} Email Me This Quote
        </button>
        <Link to="/book" data-testid="quote-book-link" className="flex-1 inline-flex items-center justify-center gap-2 border border-brand text-brand hover:bg-sky font-semibold px-6 py-3.5 rounded-xl transition-colors">
          Book Online <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
      <p className="mt-3 text-xs text-ink/50 text-center">Estimate sent securely to info@streamvans.com — no obligation.</p>
    </form>
  );
}
