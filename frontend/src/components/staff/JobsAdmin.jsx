import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Loader2, MapPin, Calendar, PoundSterling, User, Mail, Phone, Image as ImageIcon, ChevronDown, Star, Gavel, CheckCircle2, Trash2, UserPlus } from "lucide-react";
import { adminListJobs, adminJobBids, adminListDrivers, adminCompleteJob, adminAssignJob, adminDeleteJob, fileUrl } from "../../api";
import { JOB_STATUS } from "../../marketplace";

export default function JobsAdmin({ token }) {
  const [jobs, setJobs] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [openBids, setOpenBids] = useState({});
  const [bidsCache, setBidsCache] = useState({});
  const [assignSel, setAssignSel] = useState({});
  const [busy, setBusy] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try { setJobs(await adminListJobs(token)); }
    catch { toast.error("Could not load job posts."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { adminListDrivers(token).then(setDrivers).catch(() => {}); }, [token]);

  const verifiedDrivers = drivers.filter((d) => d.status === "verified");
  const driverName = (id) => drivers.find((d) => d.id === id)?.name || "—";

  const toggleBids = async (id) => {
    const next = !openBids[id];
    setOpenBids((o) => ({ ...o, [id]: next }));
    if (next && !bidsCache[id]) {
      try { const data = await adminJobBids(token, id); setBidsCache((c) => ({ ...c, [id]: data })); }
      catch { toast.error("Could not load bids."); }
    }
  };

  const withBusy = async (id, fn) => {
    setBusy((b) => ({ ...b, [id]: true }));
    try { await fn(); await load(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Action failed."); }
    finally { setBusy((b) => ({ ...b, [id]: false })); }
  };

  const doComplete = (id) => withBusy(id, async () => {
    await adminCompleteJob(token, id);
    toast.success("Job marked as completed.");
  });

  const doAssign = (id) => {
    const driverId = assignSel[id];
    if (!driverId) { toast.error("Select a driver first."); return; }
    return withBusy(id, async () => {
      const r = await adminAssignJob(token, id, driverId);
      toast.success(`Job assigned to ${r.assignedTo}.`);
    });
  };

  const doDelete = (id) => {
    if (!window.confirm("Delete this job post permanently? This cannot be undone.")) return;
    return withBusy(id, async () => {
      await adminDeleteJob(token, id);
      toast.success("Job deleted.");
    });
  };

  if (loading) return <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-bright mx-auto" /></div>;
  if (jobs.length === 0) return <div className="py-10 text-center text-ink/50" data-testid="jobs-admin-empty">No customer job posts yet.</div>;

  return (
    <div className="space-y-4" data-testid="jobs-admin">
      {jobs.map((j) => {
        const st = JOB_STATUS[j.status] || { label: j.status, cls: "bg-slate-100 text-slate-600" };
        const bids = bidsCache[j.id] || [];
        return (
          <div key={j.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`job-admin-${j.id}`}>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs text-ink/50">{j.id}</span>
                <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{j.jobType}</span>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
              </div>
              {j.budget && <span className="inline-flex items-center gap-1 text-sm font-bold text-navy"><PoundSterling className="h-4 w-4" />{j.budget}</span>}
            </div>
            <div className="mt-3 grid sm:grid-cols-2 gap-x-6 gap-y-1.5 text-sm text-ink/80">
              <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-bright shrink-0 mt-0.5" /> <span><strong>From:</strong> {j.pickupFull || j.pickupArea}</span></p>
              <p className="flex items-start gap-2"><MapPin className="h-4 w-4 text-brand shrink-0 mt-0.5" /> <span><strong>To:</strong> {j.deliveryFull || j.deliveryArea}</span></p>
              {j.date && <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-bright shrink-0" /> {j.date} {j.timePreference}</p>}
              <p className="flex items-center gap-2"><User className="h-4 w-4 text-bright shrink-0" /> {j.customerName}</p>
              <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-bright shrink-0" /> {j.customerEmail}</p>
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-bright shrink-0" /> {j.customerPhone}</p>
            </div>
            {j.itemDescription && <p className="mt-2 text-sm text-ink/70"><strong>Items:</strong> {j.itemDescription}</p>}
            {j.accessNotes && <p className="text-xs text-ink/50">Access: {j.accessNotes}</p>}
            {j.paymentStatus === "paid" && (
              <p className="mt-2 text-xs text-emerald-700 bg-emerald-50 rounded-lg px-3 py-1.5 inline-block">Booked £{j.acceptedAmount} • commission £{j.commission} • driver £{j.driverEarnings} • payout: {j.payoutStatus}</p>
            )}
            {(j.photos || []).length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {j.photos.map((fid) => (
                  <a key={fid} href={fileUrl(fid, token)} target="_blank" rel="noopener noreferrer" className="h-16 w-16 rounded-lg overflow-hidden border border-slate-200 flex items-center justify-center bg-slate-50" data-testid={`job-photo-link-${fid}`}>
                    <img src={fileUrl(fid, token)} alt="item" className="h-full w-full object-cover" onError={(e) => { e.target.style.display = "none"; }} />
                    <ImageIcon className="h-5 w-5 text-ink/30 absolute" />
                  </a>
                ))}
              </div>
            )}
            <button onClick={() => toggleBids(j.id)} data-testid={`toggle-bids-${j.id}`} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-navy transition-colors">
              <Gavel className="h-4 w-4" /> {j.bidCount || 0} bid{(j.bidCount || 0) === 1 ? "" : "s"} <ChevronDown className={`h-4 w-4 transition-transform ${openBids[j.id] ? "rotate-180" : ""}`} />
            </button>
            {openBids[j.id] && (
              <div className="mt-2 space-y-2" data-testid={`bids-list-${j.id}`}>
                {bids.length === 0 ? <p className="text-xs text-ink/40">No bids yet.</p> : bids.map((b) => (
                  <div key={b.id} className={`rounded-lg border px-3 py-2 text-sm flex items-center justify-between ${b.status === "accepted" ? "border-emerald-200 bg-emerald-50" : "border-slate-100 bg-slate-50"}`}>
                    <div>
                      <span className="font-semibold text-navy">{b.driver.name}</span>
                      <span className="text-xs text-ink/50 ml-2 inline-flex items-center gap-1"><Star className="h-3 w-3 fill-amber-400 text-amber-400" />{b.driver.rating || "New"} • {b.driver.badge} • {b.driver.completedJobs} jobs</span>
                      {b.message && <p className="text-xs text-ink/60 mt-0.5">“{b.message}”</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold text-navy">£{b.amount}</div>
                      <div className="text-[11px] text-ink/40">{b.status}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center gap-2" data-testid={`job-actions-${j.id}`}>
              {j.assignedDriverId && (
                <span className="text-xs text-ink/60 mr-1">Assigned: <strong className="text-navy">{driverName(j.assignedDriverId)}</strong></span>
              )}
              {j.status !== "completed" && j.status !== "cancelled" && (
                <>
                  <select
                    data-testid={`assign-select-${j.id}`}
                    value={assignSel[j.id] || ""}
                    onChange={(e) => setAssignSel((s) => ({ ...s, [j.id]: e.target.value }))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-bright"
                  >
                    <option value="">Select driver…</option>
                    {verifiedDrivers.map((d) => (<option key={d.id} value={d.id}>{d.name}</option>))}
                  </select>
                  <button data-testid={`assign-btn-${j.id}`} onClick={() => doAssign(j.id)} disabled={busy[j.id]}
                    className="inline-flex items-center gap-1.5 bg-bright hover:bg-brand text-white text-sm font-semibold px-3.5 py-2 rounded-lg transition-colors disabled:opacity-60">
                    <UserPlus className="h-4 w-4" /> Assign
                  </button>
                  <button data-testid={`complete-btn-${j.id}`} onClick={() => doComplete(j.id)} disabled={busy[j.id]}
                    className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-3.5 py-2 rounded-lg transition-colors disabled:opacity-60">
                    <CheckCircle2 className="h-4 w-4" /> Mark Completed
                  </button>
                </>
              )}
              <button data-testid={`delete-btn-${j.id}`} onClick={() => doDelete(j.id)} disabled={busy[j.id]}
                className="inline-flex items-center gap-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 text-sm font-semibold px-3.5 py-2 rounded-lg transition-colors disabled:opacity-60 ml-auto">
                {busy[j.id] ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />} Delete
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
