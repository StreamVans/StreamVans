import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Loader2, AlertTriangle, CheckCircle2, User, Truck, Phone } from "lucide-react";
import { adminDisputes, adminResolveDispute } from "../../api";
import { JOB_STATUS } from "../../marketplace";

export default function DisputesAdmin({ token }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resolving, setResolving] = useState(null);
  const [text, setText] = useState({});

  const load = useCallback(async () => {
    setLoading(true);
    try { setRows(await adminDisputes(token)); }
    catch { toast.error("Could not load disputes."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const resolve = async (id) => {
    const resolution = (text[id] || "").trim();
    if (!resolution) { toast.error("Add a short resolution note."); return; }
    setResolving(id);
    try { await adminResolveDispute(token, id, resolution); toast.success("Dispute resolved."); load(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Could not resolve."); }
    finally { setResolving(null); }
  };

  if (loading) return <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-bright mx-auto" /></div>;
  if (rows.length === 0) return <div className="py-10 text-center text-ink/50" data-testid="disputes-empty">No disputes raised. 🎉</div>;

  const open = rows.filter((r) => r.dispute?.status === "open");
  const resolved = rows.filter((r) => r.dispute?.status === "resolved");

  return (
    <div className="space-y-4" data-testid="disputes-admin">
      <p className="text-sm text-ink/60">{open.length} open · {resolved.length} resolved</p>
      {rows.map((r) => {
        const d = r.dispute || {};
        const st = JOB_STATUS[r.status] || {};
        const isOpen = d.status === "open";
        return (
          <div key={r.id} className={`rounded-xl border p-5 ${isOpen ? "border-red-200 bg-red-50/40" : "border-slate-100 bg-white"}`} data-testid={`dispute-${r.id}`}>
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs text-ink/50">{r.id}</span>
                <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{r.jobType}</span>
                <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
              </div>
              {isOpen ? (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-red-600"><AlertTriangle className="h-4 w-4" /> Open · raised by {d.by}</span>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Resolved</span>
              )}
            </div>
            <p className="mt-3 text-sm text-ink/80 bg-white rounded-lg border border-slate-100 px-3 py-2.5">“{d.reason}”</p>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-ink/60">
              <span className="inline-flex items-center gap-1"><User className="h-3.5 w-3.5" /> {r.customerName} · {r.customerPhone}</span>
              {r.driver && <span className="inline-flex items-center gap-1"><Truck className="h-3.5 w-3.5" /> {r.driver.name}{r.driverPhone ? ` · ${r.driverPhone}` : ""}</span>}
              <span>Amount: £{r.acceptedAmount}</span>
            </div>
            {isOpen ? (
              <div className="mt-4 flex flex-col sm:flex-row gap-2">
                <input value={text[r.id] || ""} onChange={(e) => setText((t) => ({ ...t, [r.id]: e.target.value }))} data-testid={`dispute-note-${r.id}`} placeholder="Resolution note…" className="flex-1 rounded-lg border border-slate-200 px-3 py-2.5 text-sm focus:ring-2 focus:ring-brand/30 outline-none" />
                <button onClick={() => resolve(r.id)} disabled={resolving === r.id} data-testid={`resolve-dispute-${r.id}`} className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white text-sm font-semibold px-5 py-2.5 rounded-lg transition-colors">
                  {resolving === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />} Resolve
                </button>
              </div>
            ) : d.resolution ? (
              <p className="mt-3 text-xs text-emerald-800 bg-emerald-50 rounded-lg px-3 py-2">Resolution: {d.resolution}</p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
