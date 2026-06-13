import { Link } from "react-router-dom";
import { Truck, FileText, Gavel, ArrowRight } from "lucide-react";
import SectionHeading from "../common/SectionHeading";

const OPTIONS = [
  { icon: Truck, title: "Book StreamVans Directly", desc: "Choose your service and confirm a StreamVans booking online in minutes.", to: "/book", cta: "Book Direct", testid: "cta-book-direct" },
  { icon: FileText, title: "Request a Quote", desc: "Get an instant, no-obligation estimate tailored to your move.", to: "/quote", cta: "Request a Quote", testid: "cta-request-quote" },
  { icon: Gavel, title: "Post a Job for Drivers to Bid", desc: "Post your job and receive competitive bids from verified StreamVans drivers.", to: "/post-job", cta: "Post a Job", testid: "cta-post-job" },
];

export default function MarketplaceCTA() {
  return (
    <section className="py-20 sm:py-24 bg-white" data-testid="marketplace-cta">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <SectionHeading eyebrow="Three Ways to Move" title="Book direct, get a quote, or let drivers bid" subtitle="StreamVans now works like a marketplace — choose what suits you best." />
        <div className="mt-12 grid md:grid-cols-3 gap-6">
          {OPTIONS.map((o) => (
            <div key={o.title} className="reveal group rounded-2xl border border-slate-100 bg-sky/40 p-7 flex flex-col hover:shadow-card transition-shadow">
              <span className="h-12 w-12 rounded-xl bg-brand/10 flex items-center justify-center"><o.icon className="h-6 w-6 text-brand" /></span>
              <h3 className="mt-5 font-heading font-bold text-xl text-navy">{o.title}</h3>
              <p className="mt-2 text-sm text-ink/70 flex-1">{o.desc}</p>
              <Link to={o.to} data-testid={o.testid} className="mt-5 inline-flex items-center gap-2 font-semibold text-brand group-hover:gap-3 transition-all">{o.cta} <ArrowRight className="h-4 w-4" /></Link>
            </div>
          ))}
        </div>
        <div className="reveal mt-8 rounded-2xl bg-navy text-white p-7 sm:p-9 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <span className="h-12 w-12 rounded-xl bg-white/10 flex items-center justify-center shrink-0"><Truck className="h-6 w-6 text-sky" /></span>
            <div>
              <h3 className="font-heading font-bold text-xl">Are you a driver, van owner or transport company?</h3>
              <p className="mt-1.5 text-white/70 text-sm max-w-xl">Join the StreamVans partner network for free, get verified, and bid for customer jobs across Scotland &amp; the UK.</p>
            </div>
          </div>
          <Link to="/join-driver" data-testid="cta-join-driver" className="btn-shimmer inline-flex items-center gap-2 bg-bright hover:bg-white hover:text-navy text-navy font-semibold px-6 py-3.5 rounded-xl transition-colors whitespace-nowrap">Join as a Driver <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>
    </section>
  );
}
