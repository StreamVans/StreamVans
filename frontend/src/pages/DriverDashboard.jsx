import { useState, useEffect, useCallback, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  LogOut, Loader2, ShieldCheck, Clock, XCircle, Ban, MapPin, Calendar, FileText,
  PoundSterling, Truck, Star, BadgeCheck, Phone, Mail, User, CheckCircle2, Send, Navigation, AlertTriangle,
} from "lucide-react";
import useSeo from "../hooks/useSeo";
import { driverMe, fetchAvailableJobs, fetchMyJobs, fetchMyBids, submitBid, driverUpdateJobStatus, withdrawBid, updateJobLocation, raiseDriverDispute, driverConnectStatus, driverConnectOnboard, driverConnectLoginLink } from "../api";
import { getDriverSession, clearDriverSession, BADGE_STYLES, JOB_STATUS, NEXT_DRIVER_STATUS, DRIVER_STATUS_LABEL } from "../marketplace";

const STATUS = {
  pending: { label: "Pending verification", icon: Clock, cls: "bg-amber-50 text-amber-700 border-amber-200", note: "Our team is reviewing your documents. You'll be able to view and bid on jobs once verified." },
  verified: { label: "Verified partner", icon: ShieldCheck, cls: "bg-emerald-50 text-emerald-700 border-emerald-200", note: "You're verified — browse available jobs below and submit your bids." },
  rejected: { label: "Application rejected", icon: XCircle, cls: "bg-red-50 text-red-700 border-red-200", note: "Your application was not approved. Please contact StreamVans for details." },
  suspended: { label: "Account suspended", icon: Ban, cls: "bg-red-50 text-red-700 border-red-200", note: "Your account is currently suspended. Please contact StreamVans." },
};

function BidForm({ job, token, onDone }) {
  const [amount, setAmount] = useState(job.myBid?.amount || "");
  const [message, setMessage] = useState("");
  const [etaText, setEtaText] = useState("");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!amount || Number(amount) <= 0) { toast.error("Enter a valid bid amount."); return; }
    setBusy(true);
    try {
      await submitBid(token, job.id, { amount: Number(amount), message, etaText });
      toast.success(job.myBid ? "Bid updated!" : "Bid submitted!");
      onDone();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not submit bid."); }
    finally { setBusy(false); }
  };
  return (
    <div className="mt-4 border-t border-slate-100 pt-4 space-y-2" data-testid={`bid-form-${job.id}`}>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <PoundSterling className="h-4 w-4 text-ink/40 absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={amount} onChange={(e) => setAmount(e.target.value)} data-testid={`bid-amount-${job.id}`} placeholder="Your bid" inputMode="decimal"
            className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-brand/30 outline-none" />
        </div>
        <input value={etaText} onChange={(e) => setEtaText(e.target.value)} data-testid={`bid-eta-${job.id}`} placeholder="ETA e.g. 2-3 hrs"
          className="flex-1 px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-brand/30 outline-none" />
      </div>
      <input value={message} onChange={(e) => setMessage(e.target.value)} data-testid={`bid-message-${job.id}`} placeholder="Message to customer (optional)"
        className="w-full px-3 py-2.5 rounded-lg border border-slate-200 text-sm focus:ring-2 focus:ring-brand/30 outline-none" />
      <button onClick={send} disabled={busy} data-testid={`bid-submit-${job.id}`}
        className="w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-4 py-2.5 rounded-lg transition-colors">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {job.myBid ? "Update bid" : "Submit bid"}
      </button>
    </div>
  );
}

function PayoutsCard({ token }) {
  const [st, setSt] = useState(null);
  const [busy, setBusy] = useState(false);
  const refresh = useCallback(async () => {
    try { setSt(await driverConnectStatus(token)); } catch { /* ignore */ }
  }, [token]);
  useEffect(() => { refresh(); }, [refresh]);

  const startOnboarding = async () => {
    setBusy(true);
    try {
      const { url } = await driverConnectOnboard(token, window.location.origin);
      window.location.href = url;
    } catch (e) {
      toast.error(e?.response?.data?.detail || "Could not start payout setup.");
      setBusy(false);
    }
  };
  const openDashboard = async () => {
    setBusy(true);
    try { const { url } = await driverConnectLoginLink(token); window.open(url, "_blank"); }
    catch (e) { toast.error(e?.response?.data?.detail || "Could not open Stripe."); }
    finally { setBusy(false); }
  };

  const enabled = st?.payoutsEnabled;
  const pending = st?.connected && !st?.payoutsEnabled;
  return (
    <div className="mt-4 rounded-2xl border border-slate-100 bg-white shadow-card p-5" data-testid="payouts-card">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="flex items-start gap-3">
          <span className={`h-11 w-11 rounded-xl flex items-center justify-center ${enabled ? "bg-emerald-50" : "bg-sky"}`}>
            <PoundSterling className={`h-5 w-5 ${enabled ? "text-emerald-600" : "text-brand"}`} />
          </span>
          <div>
            <h3 className="font-heading font-bold text-navy">Payouts</h3>
            {enabled ? (
              <p className="text-sm text-emerald-700 font-medium" data-testid="payouts-status">Connected — you're paid automatically (95% of each job) when the customer confirms completion.</p>
            ) : pending ? (
              <p className="text-sm text-amber-700" data-testid="payouts-status">Stripe is verifying your details. Finish any remaining steps to enable payouts.</p>
            ) : (
              <p className="text-sm text-ink/60" data-testid="payouts-status">Set up payouts to receive 95% of each completed job directly to your bank — automatically.</p>
            )}
          </div>
        </div>
        {enabled ? (
          <button onClick={openDashboard} disabled={busy} data-testid="payouts-dashboard-btn" className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <BadgeCheck className="h-4 w-4 text-emerald-600" />} Stripe dashboard
          </button>
        ) : (
          <button onClick={startOnboarding} disabled={busy} data-testid="payouts-setup-btn" className="btn-shimmer inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-4 py-2.5 rounded-lg transition-colors">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PoundSterling className="h-4 w-4" />} {pending ? "Continue payout setup" : "Set up payouts with Stripe"}
          </button>
        )}
      </div>
    </div>
  );
}

export default function DriverDashboard() {
  useSeo("Driver Dashboard | StreamVans", "Your StreamVans driver dashboard.", "/driver/dashboard");
  const navigate = useNavigate();
  const session = getDriverSession();
  const [driver, setDriver] = useState(session?.driver || null);
  const [jobs, setJobs] = useState([]);
  const [myJobs, setMyJobs] = useState([]);
  const [myBids, setMyBids] = useState([]);
  const [tab, setTab] = useState("available");
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(null);
  const watchRef = useRef(null);

  const load = useCallback(async () => {
    if (!session?.token) { navigate("/driver/login"); return; }
    setLoading(true);
    try {
      const me = await driverMe(session.token);
      setDriver(me);
      if (me.status === "verified") {
        const [a, mj, mb] = await Promise.all([
          fetchAvailableJobs(session.token), fetchMyJobs(session.token), fetchMyBids(session.token),
        ]);
        setJobs(a); setMyJobs(mj); setMyBids(mb);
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

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("connect") === "done") {
      toast.success("Payout setup updated — your status has been refreshed.");
    }
  }, []);

  const advance = async (job) => {
    const next = NEXT_DRIVER_STATUS[job.status];
    if (!next) return;
    try {
      await driverUpdateJobStatus(session.token, job.id, next);
      toast.success(`Status updated to ${(JOB_STATUS[next] || {}).label}`);
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not update status."); }
  };

  const withdraw = async (jobId) => {
    if (!window.confirm("Withdraw your bid on this job?")) return;
    try {
      await withdrawBid(session.token, jobId);
      toast.success("Bid withdrawn.");
      load();
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not withdraw bid."); }
  };

  const stopSharing = useCallback(() => {
    if (watchRef.current != null) { navigator.geolocation.clearWatch(watchRef.current); watchRef.current = null; }
    setSharing(null);
  }, []);

  const toggleShareLocation = (jobId) => {
    if (sharing === jobId) { stopSharing(); toast.message("Stopped sharing your location."); return; }
    if (!navigator.geolocation) { toast.error("Location is not available on this device."); return; }
    if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current);
    setSharing(jobId);
    toast.success("Sharing your live location with the customer.");
    watchRef.current = navigator.geolocation.watchPosition(
      (pos) => { updateJobLocation(session.token, jobId, pos.coords.latitude, pos.coords.longitude).catch(() => {}); },
      () => { toast.error("Couldn't access your location. Please allow location access."); stopSharing(); },
      { enableHighAccuracy: true, maximumAge: 15000 }
    );
  };

  useEffect(() => () => { if (watchRef.current != null) navigator.geolocation.clearWatch(watchRef.current); }, []);

  const reportProblem = async (jobId) => {
    const reason = window.prompt("Describe the problem with this job:");
    if (!reason || !reason.trim()) return;
    try {
      await raiseDriverDispute(session.token, jobId, reason.trim());
      toast.success("Your report has been sent to StreamVans support.");
    } catch (e) { toast.error(e?.response?.data?.detail || "Could not submit your report."); }
  };

  const logout = () => { clearDriverSession(); navigate("/driver/login"); };

  if (loading || !driver) {
    return <div className="pt-32 pb-24 text-center" data-testid="driver-dashboard-loading"><Loader2 className="h-8 w-8 animate-spin text-brand mx-auto" /></div>;
  }

  const s = STATUS[driver.status] || STATUS.pending;
  const activeJobs = myJobs.filter((j) => j.status !== "completed");
  const completedJobs = myJobs.filter((j) => j.status === "completed");

  const TABS = [
    { id: "available", label: `Available (${jobs.length})` },
    { id: "myjobs", label: `My Jobs (${activeJobs.length})` },
    { id: "mybids", label: `My Bids (${myBids.length})` },
  ];

  return (
    <div className="pt-24 pb-24" data-testid="driver-dashboard-page">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between flex-wrap gap-4 mt-6">
          <div className="flex items-center gap-3">
            <span className="h-12 w-12 rounded-xl bg-navy flex items-center justify-center"><Truck className="h-6 w-6 text-sky" /></span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-heading font-extrabold text-2xl text-navy">Hi, {driver.name.split(" ")[0]}</h1>
                {driver.status === "verified" && <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${BADGE_STYLES[driver.badge]}`} data-testid="driver-badge"><BadgeCheck className="h-3 w-3 inline -mt-0.5" /> {driver.badge}</span>}
              </div>
              <p className="text-sm text-ink/60">{driver.vehicleType}{driver.vehicleReg ? ` • ${driver.vehicleReg}` : ""}</p>
            </div>
          </div>
          <button onClick={logout} data-testid="driver-logout" className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors"><LogOut className="h-4 w-4" /> Logout</button>
        </div>

        {driver.status === "verified" && (
          <div className="mt-6 grid grid-cols-3 gap-3" data-testid="driver-stats">
            <div className="rounded-xl border border-slate-100 bg-white shadow-card p-4 text-center">
              <div className="text-2xl font-extrabold text-navy">{driver.completedJobs}</div><div className="text-xs text-ink/50">Jobs completed</div>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white shadow-card p-4 text-center">
              <div className="text-2xl font-extrabold text-navy flex items-center justify-center gap-1"><Star className="h-5 w-5 fill-amber-400 text-amber-400" />{driver.rating || "—"}</div><div className="text-xs text-ink/50">{driver.reviewCount} reviews</div>
            </div>
            <div className="rounded-xl border border-slate-100 bg-white shadow-card p-4 text-center">
              <div className="text-2xl font-extrabold text-navy">£{driver.totalEarnings}</div><div className="text-xs text-ink/50">Total earnings</div>
            </div>
          </div>
        )}

        {driver.status === "verified" && <PayoutsCard token={session.token} />}

        <div className={`mt-7 rounded-2xl border p-5 flex items-start gap-3 ${s.cls}`} data-testid="driver-status-banner">
          <s.icon className="h-6 w-6 shrink-0" />
          <div>
            <div className="font-semibold">{s.label}</div>
            <p className="text-sm opacity-90 mt-0.5">{s.note}</p>
          </div>
        </div>

        {driver.status !== "verified" ? (
          <div className="mt-8 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="jobs-locked">
            <Clock className="h-8 w-8 mx-auto text-ink/30" />
            <p className="mt-3 text-sm">Available jobs unlock once your account is <strong>verified</strong>.</p>
          </div>
        ) : (
          <>
            <div className="mt-8 flex gap-2 border-b border-slate-200" data-testid="driver-tabs">
              {TABS.map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)} data-testid={`tab-${t.id}`}
                  className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab === t.id ? "border-brand text-brand" : "border-transparent text-ink/50 hover:text-ink"}`}>{t.label}</button>
              ))}
            </div>

            {/* AVAILABLE */}
            {tab === "available" && (
              jobs.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="jobs-empty">No open jobs right now — check back soon.</div>
              ) : (
                <div className="mt-6 grid md:grid-cols-2 gap-4" data-testid="jobs-list">
                  {jobs.map((j) => (
                    <div key={j.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`job-card-${j.id}`}>
                      <div className="flex items-center justify-between">
                        <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{j.jobType}</span>
                        {j.budget && <span className="inline-flex items-center gap-1 text-sm font-bold text-navy"><PoundSterling className="h-4 w-4" />{j.budget}</span>}
                      </div>
                      <div className="mt-3 space-y-1.5 text-sm text-ink/80">
                        <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-bright shrink-0" /> {j.pickupArea || "Area hidden"} → {j.deliveryArea || "Area hidden"}</p>
                        {j.date && <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-bright shrink-0" /> {j.date}{j.timePreference ? ` • ${j.timePreference}` : ""}</p>}
                        {j.itemDescription && <p className="text-ink/70">{j.itemDescription}</p>}
                        {j.accessNotes && <p className="text-xs text-ink/50">Access: {j.accessNotes}</p>}
                      </div>
                      {j.myBid && <p className="mt-3 text-xs font-semibold text-emerald-700 bg-emerald-50 rounded-lg px-3 py-2" data-testid={`mybid-tag-${j.id}`}>Your current bid: £{j.myBid.amount} — you can update it below.</p>}
                      <BidForm job={j} token={session.token} onDone={load} />
                      {j.myBid && (
                        <button onClick={() => withdraw(j.id)} data-testid={`withdraw-${j.id}`} className="mt-2 w-full text-xs font-semibold text-red-600 hover:text-red-700 transition-colors">Withdraw my bid</button>
                      )}
                    </div>
                  ))}
                </div>
              )
            )}

            {/* MY JOBS */}
            {tab === "myjobs" && (
              activeJobs.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="myjobs-empty">No active jobs yet. Win a bid to see your booked jobs here.</div>
              ) : (
                <div className="mt-6 space-y-4" data-testid="myjobs-list">
                  {activeJobs.map((j) => {
                    const st = JOB_STATUS[j.status] || {};
                    const next = NEXT_DRIVER_STATUS[j.status];
                    return (
                      <div key={j.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`myjob-${j.id}`}>
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{j.jobType}</span>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
                        </div>
                        <div className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-ink/80">
                          <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-bright shrink-0 mt-0.5" /> <span><strong>From:</strong> {j.pickupFull}</span></p>
                          <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-brand shrink-0 mt-0.5" /> <span><strong>To:</strong> {j.deliveryFull}</span></p>
                          {j.date && <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-bright shrink-0" /> {j.date} {j.timePreference}</p>}
                          <p className="flex items-center gap-2 text-emerald-700 font-semibold"><PoundSterling className="h-4 w-4" /> You earn £{j.driverEarnings}</p>
                        </div>
                        <div className="mt-3 grid sm:grid-cols-3 gap-2 text-sm">
                          <p className="flex items-center gap-2"><User className="h-4 w-4 text-bright" /> {j.customerName}</p>
                          <a href={`tel:${j.customerPhone}`} className="flex items-center gap-2 text-brand font-medium" data-testid={`myjob-phone-${j.id}`}><Phone className="h-4 w-4" /> {j.customerPhone}</a>
                          <a href={`mailto:${j.customerEmail}`} className="flex items-center gap-2 text-brand font-medium truncate"><Mail className="h-4 w-4" /> {j.customerEmail}</a>
                        </div>
                        {j.itemDescription && <p className="mt-2 text-sm text-ink/70"><strong>Items:</strong> {j.itemDescription}</p>}
                        {next ? (
                          <button onClick={() => advance(j)} data-testid={`advance-${j.id}`} className="mt-4 inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-2.5 rounded-lg transition-colors">
                            <Truck className="h-4 w-4" /> {DRIVER_STATUS_LABEL[next]}
                          </button>
                        ) : (
                          <p className="mt-4 text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2 inline-flex items-center gap-2"><Clock className="h-4 w-4" /> Waiting for the customer to confirm completion to release your payout.</p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-3 border-t border-slate-100 pt-3">
                          <button onClick={() => toggleShareLocation(j.id)} data-testid={`share-location-${j.id}`} className={`inline-flex items-center gap-1.5 text-sm font-semibold transition-colors ${sharing === j.id ? "text-emerald-700" : "text-bright hover:text-brand"}`}>
                            {sharing === j.id ? <><span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" /> Sharing live location — tap to stop</> : <><Navigation className="h-4 w-4" /> Share live location</>}
                          </button>
                          <button onClick={() => reportProblem(j.id)} data-testid={`driver-report-${j.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-700 hover:text-amber-800 transition-colors"><AlertTriangle className="h-4 w-4" /> Report a problem</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )
            )}

            {/* MY BIDS */}
            {tab === "mybids" && (
              myBids.length === 0 ? (
                <div className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-ink/60" data-testid="mybids-empty">You haven't placed any bids yet.</div>
              ) : (
                <div className="mt-6 space-y-3" data-testid="mybids-list">
                  {myBids.map((b) => (
                    <div key={b.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-4 flex items-center justify-between flex-wrap gap-3" data-testid={`mybid-${b.id}`}>
                      <div>
                        <div className="font-semibold text-navy">{b.job?.jobType || "Job"} <span className="font-mono text-xs text-ink/40">{b.jobId}</span></div>
                        <div className="text-sm text-ink/60">Bid £{b.amount}{b.etaText ? ` • ${b.etaText}` : ""}</div>
                      </div>
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${b.status === "accepted" ? "bg-emerald-100 text-emerald-700" : b.status === "declined" ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-600"}`}>
                        {b.status === "accepted" ? <span className="inline-flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Won</span> : b.status === "declined" ? "Not selected" : "Pending"}
                      </span>
                    </div>
                  ))}
                </div>
              )
            )}
          </>
        )}

        <p className="mt-8 text-xs text-ink/40">Customer contact details are protected until a booking deposit is paid through StreamVans. <Link to="/join-driver" className="text-brand hover:underline">Manage documents</Link></p>
      </div>
    </div>
  );
}
