import { Link } from "react-router-dom";
import { User, Truck, ArrowRight } from "lucide-react";
import { HOW_CUSTOMER, HOW_DRIVER } from "../../content";
import SectionHeading from "../common/SectionHeading";

const Column = ({ icon: Icon, eyebrow, title, steps, accent, cta, to, testid }) => (
  <div className={`reveal rounded-lg border border-slate-200 p-7 sm:p-8 ${accent}`} data-testid={testid}>
    <div className="flex items-center gap-3">
      <span className="h-11 w-11 rounded-md bg-brand text-white flex items-center justify-center"><Icon className="h-6 w-6" /></span>
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand">{eyebrow}</p>
        <h3 className="font-heading font-bold text-xl text-navy">{title}</h3>
      </div>
    </div>
    <ol className="mt-6 space-y-3">
      {steps.map((s, i) => (
        <li key={s} className="flex items-start gap-3">
          <span className="mt-0.5 h-6 w-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center">{i + 1}</span>
          <span className="text-sm text-ink/80 leading-relaxed">{s}</span>
        </li>
      ))}
    </ol>
    <Link to={to} data-testid={`${testid}-cta`} className="mt-7 inline-flex items-center gap-2 text-sm font-semibold text-bright hover:gap-3 transition-all">{cta} <ArrowRight className="h-4 w-4" /></Link>
  </div>
);

export default function HowItWorks() {
  return (
    <section className="section-soft py-20 sm:py-24" data-testid="how-it-works">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="How It Works" title="Simple for customers, rewarding for drivers" subtitle="A transparent process from your first quote to a completed, reviewed job." />
        <div className="mt-14 grid md:grid-cols-2 gap-6">
          <Column icon={User} eyebrow="For Customers" title="Get your job done" steps={HOW_CUSTOMER} accent="bg-white" cta="Post a job" to="/post-job" testid="how-customers" />
          <Column icon={Truck} eyebrow="For Drivers" title="Win work & get paid" steps={HOW_DRIVER} accent="bg-sky/40" cta="Become a driver" to="/join-driver" testid="how-drivers" />
        </div>
      </div>
    </section>
  );
}
