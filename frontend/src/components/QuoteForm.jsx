import { useState } from "react";
import { toast } from "sonner";
import { Send, Loader2, CheckCircle2 } from "lucide-react";
import axios from "axios";
import { SERVICES } from "../content";

const API = `${process.env.REACT_APP_BACKEND_URL}/api`;
const EMPTY = { name: "", email: "", phone: "", pickupPostcode: "", deliveryPostcode: "", serviceType: SERVICES[0].nav, date: "", description: "" };
const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 transition-shadow";

export default function QuoteForm({ compact = false }) {
  const [form, setForm] = useState(EMPTY);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await axios.post(`${API}/quote-request`, form);
      setDone(true);
      toast.success("Quote request sent!", { description: "We'll email you a quote shortly." });
    } catch (err) {
      toast.error("Could not send your request. Please call or WhatsApp us.");
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-8 text-center">
        <div className="h-14 w-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto"><CheckCircle2 className="h-8 w-8 text-emerald-600" /></div>
        <h3 className="mt-4 font-heading font-bold text-xl text-navy">Thank you, {form.name.split(" ")[0] || "there"}!</h3>
        <p className="mt-2 text-sm text-ink/70">Your quote request has been received. Our team will email a tailored quote to <strong>{form.email}</strong> shortly.</p>
        <button onClick={() => { setForm(EMPTY); setDone(false); }} className="mt-5 text-sm font-semibold text-bright hover:underline">Send another request</button>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Full Name<input required className={inputCls} placeholder="Your name" value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Email<input required type="email" className={inputCls} placeholder="you@email.com" value={form.email} onChange={(e) => set("email", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Phone<input required className={inputCls} placeholder="+44..." value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Service Type
          <select className={inputCls} value={form.serviceType} onChange={(e) => set("serviceType", e.target.value)}>
            {SERVICES.map((s) => (<option key={s.slug}>{s.nav}</option>))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Pickup Postcode<input required className={inputCls} placeholder="e.g. DD1 1AA" value={form.pickupPostcode} onChange={(e) => set("pickupPostcode", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Delivery Postcode<input className={inputCls} placeholder="e.g. EH1 1AA" value={form.deliveryPostcode} onChange={(e) => set("deliveryPostcode", e.target.value)} /></label>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">Preferred Date<input type="date" className={inputCls} value={form.date} onChange={(e) => set("date", e.target.value)} /></label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium text-ink mt-4">Description<textarea rows={compact ? 2 : 3} className={inputCls} placeholder="Tell us what you need moving / transporting..." value={form.description} onChange={(e) => set("description", e.target.value)} /></label>
      <button type="submit" disabled={sending} className="btn-shimmer mt-5 w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">
        {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />} Get My Quote
      </button>
      <p className="mt-3 text-xs text-ink/50 text-center">Sent securely to info@streamvans.com — no obligation.</p>
    </form>
  );
}
