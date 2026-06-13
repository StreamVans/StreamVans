import { Link } from "react-router-dom";
import { Quote, BadgeCheck, ShieldCheck, ArrowRight } from "lucide-react";
import { DIRECTOR } from "../../content";

export default function MeetDirector() {
  return (
    <section id="founder" className="py-20 sm:py-24 bg-white scroll-mt-24" data-testid="meet-director-section">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="reveal text-center max-w-2xl mx-auto">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Leadership</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">Meet Our Director</h2>
        </div>

        <div className="mt-14 grid lg:grid-cols-[0.85fr_1.15fr] gap-10 lg:gap-14 items-center">
          {/* Photo */}
          <div className="reveal relative mx-auto w-full max-w-sm">
            <div className="absolute -bottom-4 -right-4 h-full w-full rounded-3xl bg-sky -z-0" aria-hidden="true" />
            <div className="absolute -top-4 -left-4 h-24 w-24 rounded-2xl bg-brand/10 -z-0" aria-hidden="true" />
            <img
              src={DIRECTOR.photo}
              alt={DIRECTOR.name}
              loading="lazy"
              className="relative z-10 w-full aspect-square object-cover rounded-3xl shadow-card border border-slate-100"
              data-testid="director-photo"
            />
          </div>

          {/* Content */}
          <div className="reveal">
            <h3 className="font-heading font-extrabold text-2xl sm:text-3xl text-navy" data-testid="director-name">{DIRECTOR.name}</h3>
            <p className="mt-1.5 inline-flex items-center gap-2 text-brand font-semibold">
              <BadgeCheck className="h-4.5 w-4.5" /> {DIRECTOR.role}
            </p>
            <div className="mt-5 space-y-4 text-ink/75 text-sm sm:text-base leading-relaxed">
              {DIRECTOR.bio.map((p) => (<p key={p.slice(0, 32)}>{p}</p>))}
            </div>
            <figure className="mt-7 rounded-2xl bg-navy text-white p-6 sm:p-7 relative overflow-hidden">
              <div className="absolute -top-6 -right-4 opacity-10"><Quote className="h-28 w-28" /></div>
              <blockquote className="relative font-heading text-lg sm:text-xl leading-snug">
                &ldquo;{DIRECTOR.quote}&rdquo;
              </blockquote>
              <figcaption className="relative mt-4 text-sky text-sm font-semibold">— {DIRECTOR.name}</figcaption>
            </figure>

            <div className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3" data-testid="director-credentials">
              {DIRECTOR.credentials.map((c) => (
                <div key={c} className="flex items-center gap-2.5 rounded-xl border border-slate-100 bg-sky/50 px-4 py-3">
                  <ShieldCheck className="h-5 w-5 text-bright shrink-0" />
                  <span className="text-sm font-medium text-navy">{c}</span>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Link to="/quote" data-testid="director-quote-cta" className="btn-shimmer inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">Get a Free Quote <ArrowRight className="h-5 w-5" /></Link>
              <Link to="/book" data-testid="director-book-cta" className="inline-flex items-center justify-center gap-2 border border-brand text-brand hover:bg-sky font-semibold px-6 py-3.5 rounded-xl transition-colors">Book Online</Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
