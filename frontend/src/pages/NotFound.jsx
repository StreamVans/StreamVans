import { Link } from "react-router-dom";
import useSeo from "../hooks/useSeo";

export default function NotFound() {
  useSeo("Page Not Found | StreamVans Ltd", "", "/404");
  return (
    <section className="pt-40 pb-24 bg-white min-h-screen text-center">
      <div className="max-w-md mx-auto px-6">
        <div className="font-heading font-extrabold text-6xl text-bright">404</div>
        <h1 className="mt-4 font-heading font-bold text-2xl text-navy">Page not found</h1>
        <p className="mt-3 text-ink/70">Sorry, we couldn’t find that page. Let’s get you back on the road.</p>
        <Link to="/" className="mt-6 inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3.5 rounded-xl transition-colors">Back to Home</Link>
      </div>
    </section>
  );
}
