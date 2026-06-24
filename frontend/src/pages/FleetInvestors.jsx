import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Check, TrendingUp, ShieldAlert, Send, Phone } from "lucide-react";
import { toast } from "sonner";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { BUSINESS_INFO } from "../content";
import { INVESTOR_HIGHLIGHTS, INVESTOR_MODEL, INVESTOR_TERMS } from "../seoData";
import { requestQuote } from "../api";

const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 w-full";

export default function FleetInvestors() {
  useSeo(
    "Invest or Partner Your Van | StreamVans Fleet Owners",
    "Invest a van with StreamVans or partner your own vehicle. Earn a fixed monthly return or revenue share. See expected weekly revenue, the sample return model, vehicle, maintenance and insurance terms.",
    "/fleet-owners",
  );
  useReveal([]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", option: "Invest in a van", message: "" });
  const [done, setDone] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    try {
      await requestQuote({
        name: form.name, email: form.email, phone: form.phone,
        serviceType: `Fleet Investor — ${form.option}`,
        description: form.message,
      });
      setDone(true);
      toast.success("Thanks — our partnerships team will be in touch.");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not send. Please check your details and try again.");
    }
  };

  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white">
          <span className="inline-flex items-center gap-2 text-sky text-xs font-semibold uppercase tracking-[0.2em] bg-white/10 px-3 py-1.5 rounded-md border border-white/15"><TrendingUp className="h-4 w-4" /> Fleet Owners & Investors</span>
          <h1 className="mt-5 font-heading font-extrabold text-3xl sm:text-5xl leading-tight max-w-3xl">Invest a van with StreamVans</h1>
          <p className="mt-4 text-white/85 max-w-2xl text-lg">Put a vehicle to work on our growing marketplace. Choose a fixed monthly return or a share of the revenue — we operate, maintain and keep it earning.</p>
          <a href="#enquire" className="mt-7 btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand">Register your interest <ArrowRight className="h-5 w-5" /></a>
        </div>
      </section>

      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid sm:grid-cols-3 gap-5">
            {INVESTOR_HIGHLIGHTS.map((h, i) => (
              <div key={h.title} className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6" style={{ transitionDelay: `${i * 50}ms` }}>
                <h3 className="font-heading font-bold text-navy text-lg">{h.title}</h3>
                <p className="mt-2 text-sm text-ink/70">{h.desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-14 grid lg:grid-cols-2 gap-10">
            <div className="reveal">
              <h2 className="font-heading font-extrabold text-2xl text-navy">Sample investor return model</h2>
              <p className="mt-2 text-sm text-ink/60">Illustrative only — actual figures depend on demand and utilisation.</p>
              <div className="mt-5 rounded-2xl border border-slate-100 shadow-card overflow-hidden" data-testid="investor-model">
                {INVESTOR_MODEL.map((r, i) => (
                  <div key={r.label} className={`flex items-center justify-between gap-4 px-5 py-3.5 text-sm ${i % 2 ? "bg-slate-50" : "bg-white"}`}>
                    <span className="text-ink/70">{r.label}</span>
                    <span className="font-semibold text-navy text-right">{r.value}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="reveal space-y-4">
              <h2 className="font-heading font-extrabold text-2xl text-navy">What's involved</h2>
              {INVESTOR_TERMS.map((t) => (
                <div key={t.title} className={`rounded-xl border p-4 ${t.title === "Risk statement" ? "border-amber-200 bg-amber-50" : "border-slate-100 bg-white shadow-card"}`}>
                  <div className="flex items-center gap-2">
                    {t.title === "Risk statement" ? <ShieldAlert className="h-4 w-4 text-amber-600" /> : <Check className="h-4 w-4 text-bright" />}
                    <h3 className="font-heading font-bold text-navy text-sm">{t.title}</h3>
                  </div>
                  <p className="mt-1.5 text-sm text-ink/70">{t.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="enquire" className="py-20 sm:py-24 bg-slate-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
            {done ? (
              <div className="text-center py-8" data-testid="investor-done">
                <div className="h-14 w-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto"><Check className="h-7 w-7 text-emerald-600" /></div>
                <h2 className="mt-4 font-heading font-bold text-2xl text-navy">Interest registered</h2>
                <p className="mt-2 text-ink/70">Our partnerships team will contact you with the full investor pack and terms.</p>
                <Link to="/" className="mt-6 inline-flex items-center gap-2 text-brand font-semibold">Back to home <ArrowRight className="h-4 w-4" /></Link>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4" data-testid="investor-form">
                <h2 className="font-heading font-extrabold text-2xl text-navy">Register your interest</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Name<input required data-testid="inv-name" className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Phone<input required inputMode="tel" data-testid="inv-phone" className={inputCls} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Email<input required type="email" data-testid="inv-email" className={inputCls} value={form.email} onChange={(e) => set("email", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Option
                    <select data-testid="inv-option" className={inputCls} value={form.option} onChange={(e) => set("option", e.target.value)}>
                      <option>Invest in a van</option><option>Partner my own van</option><option>Not sure yet</option>
                    </select>
                  </label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5 sm:col-span-2">Message<textarea rows={3} data-testid="inv-message" className={inputCls} value={form.message} onChange={(e) => set("message", e.target.value)} placeholder="Tell us about your vehicle or how much you'd like to invest…" /></label>
                </div>
                <button type="submit" data-testid="inv-submit" className="btn-shimmer w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors"><Send className="h-4 w-4" /> Send enquiry</button>
                <a href={`tel:${BUSINESS_INFO.mobile.replace(/\s/g, "")}`} className="w-full inline-flex items-center justify-center gap-2 border border-brand text-brand font-semibold px-5 py-3 rounded-xl hover:bg-brand hover:text-white transition-colors"><Phone className="h-4 w-4" /> Call {BUSINESS_INFO.mobile}</a>
                <p className="text-xs text-ink/40 text-center">Returns are not guaranteed. This is a commercial arrangement, not a regulated investment product.</p>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
