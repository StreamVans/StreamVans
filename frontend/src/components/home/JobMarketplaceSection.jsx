import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { MapPin, Calendar, Package, ArrowRight, ShieldCheck } from "lucide-react";
import SectionHeading from "../common/SectionHeading";

const inputCls = "w-full rounded-lg border border-slate-200 bg-white pl-10 pr-3 py-3 text-sm text-ink focus:ring-2 focus:ring-brand/30 focus:border-brand outline-none";

export default function JobMarketplaceSection() {
  const navigate = useNavigate();
  const [f, setF] = useState({ pickupFull: "", deliveryFull: "", date: "", itemDescription: "" });
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const submit = (e) => {
    e.preventDefault();
    navigate("/post-job", { state: f });
  };

  return (
    <section className="section-soft py-20 sm:py-24" data-testid="job-marketplace-section">
      <div className="max-w-5xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Job Marketplace" title="Need transport? Post your job" subtitle="Tell us the basics and receive competitive quotes from verified transport providers across the UK." />
        <form onSubmit={submit} className="mt-10 rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-card" data-testid="quick-post-job-form">
          <div className="grid sm:grid-cols-2 gap-4">
            <div className="relative">
              <MapPin className="h-4 w-4 text-bright absolute left-3 top-1/2 -translate-y-1/2" />
              <input required value={f.pickupFull} onChange={(e) => set("pickupFull", e.target.value)} data-testid="quick-pickup" className={inputCls} placeholder="Pickup location" />
            </div>
            <div className="relative">
              <MapPin className="h-4 w-4 text-brand absolute left-3 top-1/2 -translate-y-1/2" />
              <input required value={f.deliveryFull} onChange={(e) => set("deliveryFull", e.target.value)} data-testid="quick-delivery" className={inputCls} placeholder="Delivery location" />
            </div>
            <div className="relative">
              <Calendar className="h-4 w-4 text-bright absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} data-testid="quick-date" className={inputCls} />
            </div>
            <div className="relative">
              <Package className="h-4 w-4 text-bright absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={f.itemDescription} onChange={(e) => set("itemDescription", e.target.value)} data-testid="quick-desc" className={inputCls} placeholder="What needs moving?" />
            </div>
          </div>
          <div className="mt-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <p className="text-xs text-ink/50 flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Free to post • Your details stay private until you book</p>
            <button type="submit" data-testid="quick-post-submit" className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-bright hover:bg-brand text-white font-semibold px-7 py-3.5 rounded-lg transition-colors">
              Post a Job <ArrowRight className="h-5 w-5" />
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
