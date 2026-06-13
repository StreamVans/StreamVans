import * as Icons from "lucide-react";
import { Link } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";
import useSeo from "../hooks/useSeo";
import { REVENUE_MODEL } from "../content";

const Card = ({ data, highlight }) => {
  const Icon = Icons[data.icon] || Icons.Circle;
  return (
    <div className={`rounded-xl border p-7 ${highlight ? "border-brand bg-navy text-white" : "border-slate-200 bg-white"}`} data-testid={`revenue-card-${data.title.toLowerCase().replace(/\s+/g, "-")}`}>
      <span className={`h-12 w-12 rounded-lg flex items-center justify-center ${highlight ? "bg-white/10" : "bg-sky"}`}>
        <Icon className={`h-6 w-6 ${highlight ? "text-sky" : "text-brand"}`} />
      </span>
      <h2 className={`mt-5 font-heading font-bold text-xl ${highlight ? "text-white" : "text-navy"}`}>{data.title}</h2>
      <ul className="mt-5 space-y-4">
        {data.items.map((it) => (
          <li key={it.title} className="flex items-start gap-3">
            <Check className={`h-5 w-5 shrink-0 mt-0.5 ${highlight ? "text-sky" : "text-emerald-600"}`} />
            <div>
              <div className={`font-semibold text-sm ${highlight ? "text-white" : "text-navy"}`}>{it.title}</div>
              <p className={`text-sm leading-relaxed ${highlight ? "text-white/70" : "text-ink/60"}`}>{it.desc}</p>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default function RevenueModelPage() {
  useSeo(
    "How StreamVans Works & Our Revenue Model | StreamVans",
    "Transparent pricing for the StreamVans transport marketplace: free for drivers to join, a simple 5% commission on completed jobs, premium listings and business accounts.",
    "/revenue-model"
  );
  return (
    <div className="pt-24" data-testid="revenue-model-page">
      <section className="bg-navy text-white py-16">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky">Transparent &amp; Fair</p>
          <h1 className="mt-4 font-heading font-extrabold text-4xl sm:text-5xl tracking-tight">How StreamVans makes money</h1>
          <p className="mt-5 text-lg text-white/80 max-w-2xl mx-auto leading-relaxed">No hidden fees. Customers compare quotes for free, drivers join for free, and StreamVans earns a small commission only when a job is completed.</p>
        </div>
      </section>

      <section className="py-16 sm:py-20 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-3 gap-6 items-start">
          <Card data={REVENUE_MODEL.customers} />
          <Card data={REVENUE_MODEL.drivers} />
          <Card data={REVENUE_MODEL.revenue} highlight />
        </div>
      </section>

      <section className="pb-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="rounded-xl border border-slate-200 bg-sky/40 p-8 text-center">
            <h2 className="font-heading font-bold text-2xl text-navy">Just 5% commission on completed jobs</h2>
            <p className="mt-3 text-ink/70 max-w-2xl mx-auto leading-relaxed">Payments are held securely in escrow and released to your chosen driver once the job is done — so everyone is protected. Drivers keep 95% of every job they complete.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link to="/post-job" className="inline-flex items-center gap-2 bg-bright hover:bg-brand text-white font-semibold px-6 py-3.5 rounded-lg transition-colors">Post a Job <ArrowRight className="h-5 w-5" /></Link>
              <Link to="/join-driver" className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-semibold px-6 py-3.5 rounded-lg transition-colors">Become a Driver</Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
