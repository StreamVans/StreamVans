import { useState, useEffect, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Mail, Package, Truck, ArrowRight, MapPin, Calendar, FileText, X, Printer, CheckCircle2 } from "lucide-react";
import useSeo from "../hooks/useSeo";
import { requestCustomerAccess, customerDashboard } from "../api";
import { JOB_STATUS } from "../marketplace";
import { BUSINESS_INFO } from "../content";

const money = (n) => `£${Number(n || 0).toFixed(2)}`;

function Invoice({ item, onClose }) {
  const isJob = item.kind === "job";
  const total = isJob ? item.acceptedAmount : item.total;
  return (
    <div className="fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4 overflow-y-auto" data-testid="invoice-modal">
      <div className="bg-white rounded-xl max-w-lg w-full my-8 print-area">
        <div className="flex items-center justify-between p-5 border-b border-slate-100 no-print">
          <h3 className="font-heading font-bold text-navy">Invoice {item.id}</h3>
          <button onClick={onClose} data-testid="invoice-close" className="p-1.5 hover:bg-slate-100 rounded-lg"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-6 text-sm">
          <div className="flex justify-between items-start">
            <div>
              <div className="font-heading font-extrabold text-xl text-navy">Stream<span className="text-bright">Vans</span> Ltd</div>
              <div className="text-xs text-ink/50 mt-1">{BUSINESS_INFO.base}<br/>{BUSINESS_INFO.email} • {BUSINESS_INFO.phone}</div>
            </div>
            <div className="text-right text-xs text-ink/60">
              <div className="font-bold text-navy text-sm">INVOICE</div>
              <div>{item.id}</div>
              <div>{(item.createdAt || "").slice(0, 10)}</div>
            </div>
          </div>
          <div className="mt-6 border-t border-slate-100 pt-4">
            <div className="text-xs uppercase text-ink/40 font-semibold">Service</div>
            <div className="mt-1 font-medium text-navy">{isJob ? item.jobType : `${item.category} — ${item.package}`}</div>
            {(item.pickup || item.pickupArea) && <div className="mt-2 text-ink/70 flex items-start gap-1.5"><MapPin className="h-4 w-4 text-bright mt-0.5" /> {isJob ? `${item.pickupArea} → ${item.deliveryArea}` : `${item.pickup} → ${item.dropoff}`}</div>}
            {item.date && <div className="mt-1 text-ink/70 flex items-center gap-1.5"><Calendar className="h-4 w-4 text-bright" /> {item.date} {item.slot || ""}</div>}
          </div>
          <div className="mt-5 border-t border-slate-100 pt-4 space-y-1.5">
            {!isJob && item.subtotal != null && <div className="flex justify-between text-ink/70"><span>Subtotal</span><span>{money(item.subtotal)}</span></div>}
            {!isJob && item.vat != null && <div className="flex justify-between text-ink/70"><span>VAT</span><span>{money(item.vat)}</span></div>}
            <div className="flex justify-between font-bold text-navy text-base pt-1"><span>Total</span><span>{money(total)}</span></div>
            <div className="flex justify-between text-xs"><span className="text-ink/50">Payment status</span><span className="font-semibold text-emerald-600">{item.paymentStatus || "—"}</span></div>
          </div>
          <p className="mt-6 text-[11px] text-ink/40 text-center">Thank you for choosing StreamVans • Company No: {BUSINESS_INFO.companyNumber}</p>
        </div>
        <div className="p-5 border-t border-slate-100 flex justify-end no-print">
          <button onClick={() => window.print()} data-testid="invoice-print" className="inline-flex items-center gap-2 bg-brand text-white font-semibold px-5 py-2.5 rounded-lg hover:bg-navy transition-colors"><Printer className="h-4 w-4" /> Print / Save PDF</button>
        </div>
      </div>
    </div>
  );
}

export default function MyJobs() {
  useSeo("My Jobs & Bookings | StreamVans", "Track your StreamVans jobs and bookings and download invoices.", "/my-jobs");
  const [params] = useSearchParams();
  const token = params.get("token");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(!!token);
  const [error, setError] = useState("");
  const [invoice, setInvoice] = useState(null);

  const load = useCallback(async () => {
    try { setData(await customerDashboard(token)); }
    catch { setError("Your access link is invalid or has expired. Request a new one below."); }
    finally { setLoading(false); }
  }, [token]);

  useEffect(() => { if (token) load(); }, [token, load]);

  const request = async (e) => {
    e.preventDefault();
    setSending(true);
    try { await requestCustomerAccess(email); setSent(true); }
    catch { toast.error("Something went wrong. Please try again."); }
    finally { setSending(false); }
  };

  if (loading) return <div className="pt-32 pb-24 text-center"><Loader2 className="h-8 w-8 animate-spin text-brand mx-auto" /></div>;

  // Dashboard view (valid token)
  if (token && data && !error) {
    const empty = data.jobs.length === 0 && data.bookings.length === 0;
    return (
      <div className="pt-24 pb-28" data-testid="customer-dashboard">
        {invoice && <Invoice item={invoice} onClose={() => setInvoice(null)} />}
        <section className="bg-navy text-white py-12">
          <div className="max-w-4xl mx-auto px-4 sm:px-6">
            <h1 className="font-heading font-extrabold text-3xl sm:text-4xl">Your dashboard</h1>
            <p className="mt-2 text-white/75 text-sm">{data.email}</p>
          </div>
        </section>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 mt-8 space-y-8">
          {empty && <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-ink/60" data-testid="dashboard-empty">No jobs or bookings yet. <Link to="/post-job" className="text-brand font-semibold">Post your first job</Link>.</div>}
          {data.jobs.length > 0 && (
            <div data-testid="dashboard-jobs">
              <h2 className="font-heading font-bold text-xl text-navy flex items-center gap-2"><Truck className="h-5 w-5 text-bright" /> Marketplace jobs</h2>
              <div className="mt-4 space-y-3">
                {data.jobs.map((j) => {
                  const st = JOB_STATUS[j.status] || { label: j.status, cls: "bg-slate-100 text-slate-600" };
                  return (
                    <div key={j.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`dash-job-${j.id}`}>
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs text-ink/50">{j.id}</span>
                          <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{j.jobType}</span>
                          <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${st.cls}`}>{st.label}</span>
                        </div>
                        {j.acceptedAmount && <span className="text-sm font-bold text-navy">{money(j.acceptedAmount)}</span>}
                      </div>
                      <p className="mt-2 text-sm text-ink/70 flex items-center gap-1.5"><MapPin className="h-4 w-4 text-bright" /> {j.pickupArea} → {j.deliveryArea} {j.date ? `• ${j.date}` : ""}</p>
                      <div className="mt-3 flex gap-2">
                        <Link to={`/job/${j.id}?token=${j.token}`} data-testid={`dash-track-${j.id}`} className="inline-flex items-center gap-1.5 bg-bright text-white text-sm font-semibold px-4 py-2 rounded-lg hover:bg-brand transition-colors">Track / Manage <ArrowRight className="h-4 w-4" /></Link>
                        {j.paymentStatus === "paid" && <button onClick={() => setInvoice(j)} data-testid={`dash-invoice-${j.id}`} className="inline-flex items-center gap-1.5 border border-slate-200 text-ink text-sm font-semibold px-4 py-2 rounded-lg hover:bg-slate-50 transition-colors"><FileText className="h-4 w-4" /> Invoice</button>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {data.bookings.length > 0 && (
            <div data-testid="dashboard-bookings">
              <h2 className="font-heading font-bold text-xl text-navy flex items-center gap-2"><Package className="h-5 w-5 text-bright" /> Direct bookings</h2>
              <div className="mt-4 space-y-3">
                {data.bookings.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-100 bg-white shadow-card p-5" data-testid={`dash-booking-${b.id}`}>
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-ink/50">{b.id}</span>
                        <span className="inline-block bg-sky text-brand text-xs font-semibold px-2.5 py-1 rounded-full">{b.category}</span>
                        {b.status && <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 capitalize">{b.status}</span>}
                      </div>
                      {b.total && <span className="text-sm font-bold text-navy">{money(b.total)}</span>}
                    </div>
                    {b.package && <p className="mt-2 text-sm text-ink/70">{b.package}{b.date ? ` • ${b.date} ${b.slot || ""}` : ""}</p>}
                    <button onClick={() => setInvoice(b)} data-testid={`dash-binvoice-${b.id}`} className="mt-3 inline-flex items-center gap-1.5 border border-slate-200 text-ink text-sm font-semibold px-4 py-2 rounded-lg hover:bg-slate-50 transition-colors"><FileText className="h-4 w-4" /> Invoice</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Email request view
  return (
    <div className="pt-32 pb-24" data-testid="my-jobs-request">
      <div className="max-w-md mx-auto px-4 sm:px-6 text-center">
        <span className="h-14 w-14 rounded-xl bg-sky flex items-center justify-center mx-auto"><Mail className="h-7 w-7 text-brand" /></span>
        <h1 className="mt-5 font-heading font-extrabold text-3xl text-navy">Track your jobs &amp; bookings</h1>
        <p className="mt-3 text-ink/70">Enter the email you used and we'll send you a secure link to your dashboard.</p>
        {error && <p className="mt-4 text-sm text-red-600 bg-red-50 rounded-lg px-4 py-3" data-testid="my-jobs-error">{error}</p>}
        {sent ? (
          <div className="mt-6 rounded-xl bg-emerald-50 border border-emerald-200 p-6" data-testid="access-sent">
            <CheckCircle2 className="h-8 w-8 text-emerald-600 mx-auto" />
            <p className="mt-2 text-sm text-emerald-900">If we have any jobs or bookings for <strong>{email}</strong>, a secure access link is on its way to your inbox.</p>
          </div>
        ) : (
          <form onSubmit={request} className="mt-6 flex flex-col gap-3" data-testid="access-form">
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="access-email" placeholder="you@email.com" className="rounded-lg border border-slate-200 px-4 py-3 text-sm focus:ring-2 focus:ring-brand/30 outline-none" />
            <button type="submit" disabled={sending} data-testid="access-submit" className="inline-flex items-center justify-center gap-2 bg-brand text-white font-semibold px-6 py-3.5 rounded-lg hover:bg-navy disabled:opacity-60 transition-colors">
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Mail className="h-5 w-5" />} Send my dashboard link
            </button>
          </form>
        )}
        <p className="mt-5 text-xs text-ink/40">Posted a job? Use the link from your confirmation email, or request access above.</p>
      </div>
    </div>
  );
}
