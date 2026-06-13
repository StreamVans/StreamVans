import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export default function FutureOfTransport() {
  return (
    <section className="py-24 sm:py-32 bg-navy text-white text-center" data-testid="future-of-transport">
      <div className="max-w-4xl mx-auto px-4 sm:px-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky">Our Mission</p>
        <h2 className="mt-4 font-heading font-extrabold text-4xl sm:text-5xl lg:text-6xl tracking-tight leading-[1.05]">
          Building the future of <span className="text-sky">UK transport</span>
        </h2>
        <p className="mt-6 text-lg text-white/80 leading-relaxed max-w-2xl mx-auto">
          StreamVans is creating a nationwide marketplace where customers can instantly connect with verified transport providers, compare quotes, book securely, and manage their logistics in one place.
        </p>
        <div className="mt-9 flex flex-wrap justify-center gap-3">
          <Link to="/post-job" data-testid="future-post-job" className="inline-flex items-center gap-2 bg-bright hover:bg-white hover:text-navy text-white font-semibold px-7 py-3.5 rounded-lg transition-colors">Post a Job <ArrowRight className="h-5 w-5" /></Link>
          <Link to="/join-driver" data-testid="future-become-driver" className="inline-flex items-center gap-2 bg-orange-500 hover:bg-orange-600 text-white font-semibold px-7 py-3.5 rounded-lg transition-colors">Become a Driver</Link>
        </div>
      </div>
    </section>
  );
}
