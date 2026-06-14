import { Link, useLocation } from "react-router-dom";
import { FileText, Sparkles } from "lucide-react";

// Sticky bottom CTA shown on small screens to lift Post-a-Job / Get-Quote conversions.
export default function StickyMobileCTA() {
  const { pathname } = useLocation();
  // Hide on flows where it would get in the way.
  const hidden = ["/post-job", "/quote", "/book"].some((p) => pathname.startsWith(p)) ||
    pathname.startsWith("/driver") || pathname.startsWith("/staff") || pathname.startsWith("/job/");
  if (hidden) return null;
  return (
    <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-slate-200 px-3 py-2.5 flex gap-2 shadow-[0_-4px_20px_rgba(18,33,58,0.08)]" data-testid="sticky-mobile-cta">
      <Link to="/post-job" data-testid="sticky-post-job" className="flex-1 inline-flex items-center justify-center gap-1.5 bg-bright text-white text-sm font-semibold py-3 rounded-lg active:scale-[0.98] transition-transform">
        <FileText className="h-4 w-4" /> Post a Job
      </Link>
      <Link to="/quote" data-testid="sticky-get-quote" className="flex-1 inline-flex items-center justify-center gap-1.5 bg-emerald-600 text-white text-sm font-semibold py-3 rounded-lg active:scale-[0.98] transition-transform">
        <Sparkles className="h-4 w-4" /> Get Quote
      </Link>
    </div>
  );
}
