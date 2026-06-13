import { useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { LogOut, Loader2, ShieldCheck, Clock, XCircle, Ban, MapPin, Calendar, FileText, PoundSterling, Truck } from "lucide-react";
import useSeo from "../hooks/useSeo";
import { driverMe, fetchAvailableJobs } from "../api";
import { getDriverSession, clearDriverSession } from "../marketplace";

const STATUS = {
  pending: { label: "Pending verification", icon: Clock, cls: "bg-amber-50 text-amber-700 border-amber-200", note: "Our team is reviewing your documents. You'll be able to view and bid on jobs once verified." },
  verified: { label: "Verified partner", icon: ShieldCheck, cls: "bg-emerald-50 text-emerald-700 border-emerald-200", note: "You're verified — browse available jobs below and submit bids (bidding coming soon)." },
  rejected: { label: "Application rejected", icon: XCircle, cls: "bg-red-50 text-red-700 border-red-200", note: "Your application was not approved. Please contact StreamVans for details." },
  suspended: { label: "Account suspended", icon: Ban, cls: "bg-red-50 text-red-700 border-red-200", note: "Your account is currently suspended. Please contact StreamVans." },
};

export default function DriverDashboard() {
  useSeo("Driver Dashboard | StreamVans", "Your StreamVans driver dashboard.", "/driver/dashboard");
  const navigate = useNavigate();
  const session = getDriverSession();
  const [driver, setDriver] = useState(session?.driver || null);
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!session?.token) { navigate("/driver/login"); return; }
    setLoading(true);
    try {
      const me = await driverMe(session.token);
      setDriver(me);
      if (me.status === "verified") {
        const j = await fetchAvailableJobs(session.token);
        setJobs(j);
      }
    } catch {
      clearDriverSession();
      toast.error("Session expired. Please log in again.");
      navigate("/driver/login");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { load(); }, [load]);

  const logout = () => { clearDriverSession(); navigate("/driver/login"); };

  if (loading || !driver) {
    return <div className="pt-32 pb-24 text-center" data-testid="driver-dashboard-loading"><Loader2 className="h-8 w-8 animate-spin text-brand mx-auto" /></div>;
  }

  const s = STATUS[driver.status] || STATUS.pending;

  return (
    <div className="pt-24 pb-24" data-testid="driver-dashboard-page">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between flex-wrap gap-4 mt-6">
          <div className="flex items-center gap-3">
            <span className="h-12 w-12 rounded-xl bg-navy flex items-center justify-center"><Truck className="h-6 w-6 text-sky" /></span>
            <div>
              <h1 className="font-heading font-extrabold text-2xl text-navy">Hi, {driver.name.split(" ")[0]}</h1>
              <p className="text-sm text-ink/60">{driver.vehicleType}{driver.vehicleReg ? ` • ${driver.vehicleReg}` : ""}</p>
            </div>
          </div>
          <button onClick={logout} data-testid="driver-logout" className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors"><LogOut className="h-4 w-4" /> Logout</button>
        </div>

        <div className={`mt-7 rounded-2xl border p-5 flex items-start gap-3 ${s.cls}`} data-testid="driver-status-banner">
          <s.icon className="h-6 w-6 shrink-0" />
          <div>
            <div className="font-semibold">{s.label}</div>
            <p className="text-sm opacity-90 mt-0.5">{s.note}</p>
          </div>
        </div>

        <div className="mt-8">
          <h2 className="font-heading font-bold text-xl text-navy flex items-center gap-2"><FileText className="h-5 w-5 text-bright" /> Available Jobs</h2>
          {driver.status !== "verified" ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="jobs-locked">
              <Clock className="h-8 w-8 mx-auto text-ink/30" />
              <p className="mt-3 text-sm">Available jobs unlock once your account is <strong>verified</strong>.</p>
            </div>
          ) : jobs.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="jobs-empty">No open jobs right now — check back soon.</div>
          ) : (
            <div className="mt-4 grid md:grid-cols-2 gap-4" data-testid="jobs-list">
              {jobs.map((j) => (
                <div key={j.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`job-card-${j.id}`}>
                  <div className="flex items-center justify-between">
                    <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{j.jobType}</span>
                    {j.budget && <span className="inline-flex items-center gap-1 text-sm font-bold text-navy"><PoundSterling className="h-4 w-4" />{j.budget}</span>}
                  </div>
                  <div className="mt-3 space-y-1.5 text-sm text-ink/80">
                    <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-bright shrink-0" /> {j.pickupArea} → {j.deliveryArea}</p>
                    {j.date && <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-bright shrink-0" /> {j.date}{j.timePreference ? ` • ${j.timePreference}` : ""}</p>}
                    {j.itemDescription && <p className="text-ink/70">{j.itemDescription}</p>}
                    {j.accessNotes && <p className="text-xs text-ink/50">Access: {j.accessNotes}</p>}
                  </div>
                  <button disabled data-testid={`bid-btn-${j.id}`} className="mt-4 w-full inline-flex items-center justify-center gap-2 border border-slate-200 text-ink/50 font-semibold px-4 py-2.5 rounded-lg cursor-not-allowed" title="Bidding launches soon">Submit Bid (coming soon)</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <p className="mt-8 text-xs text-ink/40">Customer contact details are protected until a booking deposit is paid through StreamVans. <Link to="/join-driver" className="text-brand hover:underline">Manage documents</Link></p>
      </div>
    </div>
  );
}
