import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Loader2, Briefcase, CheckCircle2, PoundSterling, Truck, AlertTriangle, Clock, Undo2, Star } from "lucide-react";
import { adminReporting } from "../../api";

const Metric = ({ icon: Icon, label, value, tone = "navy", testid }) => (
  <div className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={testid}>
    <div className="flex items-center justify-between">
      <span className="text-xs text-ink/50 font-medium">{label}</span>
      <Icon className={`h-4 w-4 ${tone === "emerald" ? "text-emerald-500" : tone === "amber" ? "text-amber-500" : tone === "red" ? "text-red-500" : "text-bright"}`} />
    </div>
    <div className={`mt-2 text-2xl font-extrabold ${tone === "emerald" ? "text-emerald-700" : tone === "amber" ? "text-amber-700" : tone === "red" ? "text-red-600" : "text-navy"}`}>{value}</div>
  </div>
);

export default function ReportingAdmin({ token }) {
  const [r, setR] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try { setR(await adminReporting(token)); }
    catch { toast.error("Could not load reporting."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  if (loading || !r) return <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-bright mx-auto" /></div>;

  return (
    <div className="space-y-6" data-testid="reporting-admin">
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink/40 mb-3">Revenue (escrow)</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric icon={PoundSterling} label="Gross marketplace value" value={`£${r.gmv}`} testid="metric-gmv" />
          <Metric icon={CheckCircle2} label="Commission earned (5%)" value={`£${r.commission}`} tone="emerald" testid="metric-commission" />
          <Metric icon={Clock} label="Payouts due to drivers" value={`£${r.payoutsDue}`} tone="amber" testid="metric-payouts-due" />
          <Metric icon={Undo2} label="Refunds due" value={`£${r.refundsDue}`} tone="red" testid="metric-refunds-due" />
        </div>
      </div>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink/40 mb-3">Jobs</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric icon={Briefcase} label="Total jobs" value={r.totalJobs} testid="metric-total-jobs" />
          <Metric icon={Clock} label="Open / Active" value={`${r.openJobs} / ${r.activeJobs}`} testid="metric-open-active" />
          <Metric icon={CheckCircle2} label="Completed" value={r.completedJobs} tone="emerald" testid="metric-completed" />
          <Metric icon={AlertTriangle} label="Open disputes" value={r.openDisputes} tone="red" testid="metric-disputes" />
        </div>
      </div>
      <div>
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink/40 mb-3">Network</h3>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Metric icon={Truck} label="Verified drivers" value={`${r.verifiedDrivers} / ${r.totalDrivers}`} tone="emerald" testid="metric-verified" />
          <Metric icon={Clock} label="Pending verification" value={r.pendingDrivers} tone="amber" testid="metric-pending" />
          <Metric icon={Star} label="Featured drivers" value={r.featuredDrivers} testid="metric-featured" />
          <Metric icon={Briefcase} label="Direct bookings" value={r.totalBookings} testid="metric-bookings" />
        </div>
      </div>
    </div>
  );
}
