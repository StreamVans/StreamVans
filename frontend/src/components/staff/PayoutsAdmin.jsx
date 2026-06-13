import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Loader2, PoundSterling, CheckCircle2, Clock, Phone, Mail, Undo2 } from "lucide-react";
import { adminPayouts, adminMarkPayout, adminRefunds, adminMarkRefund } from "../../api";
import { JOB_STATUS } from "../../marketplace";

export default function PayoutsAdmin({ token }) {
  const [rows, setRows] = useState([]);
  const [refunds, setRefunds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, r] = await Promise.all([adminPayouts(token), adminRefunds(token)]);
      setRows(p); setRefunds(r);
    } catch { toast.error("Could not load payouts."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const release = async (id) => {
    setBusy(id);
    try { await adminMarkPayout(token, id); toast.success("Payout marked as paid."); load(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Could not release payout."); }
    finally { setBusy(null); }
  };

  const refund = async (id) => {
    setBusy(id);
    try { await adminMarkRefund(token, id); toast.success("Refund marked as processed."); load(); }
    catch (e) { toast.error(e?.response?.data?.detail || "Could not mark refund."); }
    finally { setBusy(null); }
  };

  if (loading) return <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin text-bright mx-auto" /></div>;

  const held = rows.filter((r) => r.payoutStatus === "held").reduce((s, r) => s + (r.driverEarnings || 0), 0);
  const due = rows.filter((r) => r.payoutStatus === "due").reduce((s, r) => s + (r.driverEarnings || 0), 0);
  const commission = rows.reduce((s, r) => s + (r.commission || 0), 0);

  return (
    <div className="space-y-5" data-testid="payouts-admin">
      <div className="grid sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-slate-100 bg-white shadow-card p-4"><div className="text-xs text-ink/50">In escrow (in progress)</div><div className="text-xl font-extrabold text-navy">£{held.toFixed(2)}</div></div>
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><div className="text-xs text-amber-700">Payouts due to drivers</div><div className="text-xl font-extrabold text-amber-800">£{due.toFixed(2)}</div></div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4"><div className="text-xs text-emerald-700">Total commission (5%)</div><div className="text-xl font-extrabold text-emerald-800">£{commission.toFixed(2)}</div></div>
      </div>

      {rows.length === 0 ? (
        <div className="py-10 text-center text-ink/50" data-testid="payouts-empty">No escrow payments yet.</div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const st = JOB_STATUS[r.status] || {};
            return (
              <div key={r.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`payout-${r.id}`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-ink/50">{r.id}</span>
                    <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{r.jobType}</span>
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
                  </div>
                  {r.payoutStatus === "paid" ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Paid out</span>
                  ) : r.payoutStatus === "due" ? (
                    <button onClick={() => release(r.id)} disabled={busy === r.id} data-testid={`release-${r.id}`} className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
                      {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <PoundSterling className="h-4 w-4" />} Release payout
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-ink/50"><Clock className="h-4 w-4" /> Held in escrow</span>
                  )}
                </div>
                <div className="mt-3 grid sm:grid-cols-4 gap-x-6 gap-y-1.5 text-sm text-ink/80">
                  <p><strong>Driver:</strong> {r.driver?.name}</p>
                  <p><strong>Total paid:</strong> £{r.acceptedAmount}</p>
                  <p className="text-emerald-700"><strong>Commission:</strong> £{r.commission}</p>
                  <p className="text-brand font-semibold"><strong>Driver gets:</strong> £{r.driverEarnings}</p>
                </div>
                {r.payoutStatus === "due" && (
                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink/60">
                    {r.driverPhone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {r.driverPhone}</span>}
                    {r.driverEmail && <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {r.driverEmail}</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Refunds */}
      {refunds.length > 0 && (
        <div className="pt-4 border-t border-slate-100" data-testid="refunds-section">
          <h3 className="font-heading font-bold text-lg text-navy flex items-center gap-2"><Undo2 className="h-5 w-5 text-red-500" /> Refunds ({refunds.filter((r) => r.refundStatus === "due").length} due)</h3>
          <div className="mt-3 space-y-3">
            {refunds.map((r) => (
              <div key={r.id} className="rounded-xl border border-red-100 bg-red-50/40 p-4" data-testid={`refund-${r.id}`}>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs text-ink/50">{r.id}</span>
                    <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{r.jobType}</span>
                    <span className="text-sm font-bold text-navy">£{r.acceptedAmount}</span>
                  </div>
                  {r.refundStatus === "refunded" ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Refunded</span>
                  ) : (
                    <button onClick={() => refund(r.id)} disabled={busy === r.id} data-testid={`mark-refund-${r.id}`} className="inline-flex items-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white text-sm font-semibold px-4 py-2 rounded-lg transition-colors">
                      {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />} Mark refunded
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-xs text-ink/60">
                  <span>{r.customerName}</span>
                  {r.customerEmail && <span className="inline-flex items-center gap-1"><Mail className="h-3 w-3" /> {r.customerEmail}</span>}
                  {r.customerPhone && <span className="inline-flex items-center gap-1"><Phone className="h-3 w-3" /> {r.customerPhone}</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
