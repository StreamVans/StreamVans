import { useState } from "react";
import { Link } from "react-router-dom";
import * as Icons from "lucide-react";
import { ArrowRight, Check, Building2, Send, Phone } from "lucide-react";
import { toast } from "sonner";
import useReveal from "../hooks/useReveal";
import useSeo from "../hooks/useSeo";
import { BUSINESS_INFO } from "../content";
import { BUSINESS_SECTORS } from "../seoData";
import { requestQuote } from "../api";

const inputCls = "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 w-full";

export default function BusinessContracts() {
  useSeo(
    "Business Contracts & Trade Logistics | StreamVans Ltd",
    "Reliable contract delivery and logistics for estate agents, letting agents, student accommodation, furniture & charity shops, car dealers, auction buyers and e-commerce. Account terms available.",
    "/business-contracts",
  );
  useReveal([]);
  const [form, setForm] = useState({ name: "", email: "", phone: "", company: "", sector: BUSINESS_SECTORS[0].name, message: "" });
  const [done, setDone] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    try {
      await requestQuote({
        name: form.name, email: form.email, phone: form.phone,
        serviceType: `Business Contract — ${form.sector}`,
        description: `Company: ${form.company}\nSector: ${form.sector}\n${form.message}`,
      });
      setDone(true);
      toast.success("Thanks — our business team will be in touch shortly.");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Could not send. Please check your details and try again.");
    }
  };

  return (
    <>
      <section className="hero-gradient pt-36 pb-16 sm:pt-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 text-white">
          <span className="inline-flex items-center gap-2 text-sky text-xs font-semibold uppercase tracking-[0.2em] bg-white/10 px-3 py-1.5 rounded-md border border-white/15"><Building2 className="h-4 w-4" /> Business Contracts</span>
          <h1 className="mt-5 font-heading font-extrabold text-3xl sm:text-5xl leading-tight max-w-3xl">Contract delivery & logistics for your business</h1>
          <p className="mt-4 text-white/85 max-w-2xl text-lg">Recurring routes, account terms and dedicated drivers for trade customers across Scotland and the UK — from single deliveries to full contract logistics.</p>
          <a href="#enquire" className="mt-7 btn-shimmer inline-flex items-center gap-2 bg-white text-brand font-semibold px-6 py-3.5 rounded-xl shadow-brand">Set up a business account <ArrowRight className="h-5 w-5" /></a>
        </div>
      </section>

      <section className="py-20 sm:py-24 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <h2 className="font-heading font-extrabold text-2xl sm:text-3xl text-navy">Built for trade customers</h2>
          <p className="mt-3 text-ink/70 max-w-2xl">Whatever you move, we've got a tailored solution. Popular sectors we serve:</p>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {BUSINESS_SECTORS.map((s, i) => {
              const Icon = Icons[s.icon] || Building2;
              return (
                <div key={s.name} data-testid={`sector-${i}`} className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6" style={{ transitionDelay: `${i * 40}ms` }}>
                  <span className="h-11 w-11 rounded-xl bg-sky flex items-center justify-center"><Icon className="h-5 w-5 text-brand" /></span>
                  <h3 className="mt-4 font-heading font-bold text-navy">{s.name}</h3>
                  <p className="mt-1.5 text-sm text-ink/70">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section id="enquire" className="py-20 sm:py-24 bg-slate-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
            {done ? (
              <div className="text-center py-8" data-testid="business-done">
                <div className="h-14 w-14 rounded-full bg-emerald-50 flex items-center justify-center mx-auto"><Check className="h-7 w-7 text-emerald-600" /></div>
                <h2 className="mt-4 font-heading font-bold text-2xl text-navy">Enquiry received</h2>
                <p className="mt-2 text-ink/70">Our business team will contact you to set up your account and pricing.</p>
                <Link to="/" className="mt-6 inline-flex items-center gap-2 text-brand font-semibold">Back to home <ArrowRight className="h-4 w-4" /></Link>
              </div>
            ) : (
              <form onSubmit={submit} className="space-y-4" data-testid="business-form">
                <h2 className="font-heading font-extrabold text-2xl text-navy">Set up a business account</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Contact Name<input required data-testid="biz-name" className={inputCls} value={form.name} onChange={(e) => set("name", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Company<input data-testid="biz-company" className={inputCls} value={form.company} onChange={(e) => set("company", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Email<input required type="email" data-testid="biz-email" className={inputCls} value={form.email} onChange={(e) => set("email", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5">Phone<input required inputMode="tel" data-testid="biz-phone" className={inputCls} value={form.phone} onChange={(e) => set("phone", e.target.value)} /></label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5 sm:col-span-2">Sector
                    <select data-testid="biz-sector" className={inputCls} value={form.sector} onChange={(e) => set("sector", e.target.value)}>
                      {BUSINESS_SECTORS.map((s) => (<option key={s.name}>{s.name}</option>))}
                    </select>
                  </label>
                  <label className="text-sm font-medium text-ink flex flex-col gap-1.5 sm:col-span-2">What do you need?<textarea rows={3} data-testid="biz-message" className={inputCls} value={form.message} onChange={(e) => set("message", e.target.value)} placeholder="Volumes, routes, frequency, vehicle type…" /></label>
                </div>
                <button type="submit" data-testid="biz-submit" className="btn-shimmer w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors"><Send className="h-4 w-4" /> Send enquiry</button>
                <a href={`tel:${BUSINESS_INFO.mobile.replace(/\s/g, "")}`} className="w-full inline-flex items-center justify-center gap-2 border border-brand text-brand font-semibold px-5 py-3 rounded-xl hover:bg-brand hover:text-white transition-colors"><Phone className="h-4 w-4" /> Call {BUSINESS_INFO.mobile}</a>
              </form>
            )}
          </div>
        </div>
      </section>
    </>
  );
}
