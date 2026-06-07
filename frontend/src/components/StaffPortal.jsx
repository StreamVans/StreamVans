/* eslint-disable */
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { Lock, LogOut, Plus, Trash2, Ban, LayoutDashboard, ShieldAlert, Loader2, CalendarCheck, Send } from "lucide-react";
import { RESOURCES, TIME_SLOTS, STAFF_LOGIN_HINT, gbp } from "../mock";
import { staffLogin, listBookings, updateBookingStatus, listBlocks, createBlock, deleteBlock, resendConfirmation } from "../api";

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function StaffPortal() {
  const [token, setToken] = useState(null);
  const [creds, setCreds] = useState({ email: "", password: "" });
  const [block, setBlock] = useState({ resource: RESOURCES[0].id, date: "", slot: TIME_SLOTS[0], note: "" });
  const [bookings, setBookings] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [resendingId, setResendingId] = useState(null);

  const refresh = useCallback(async (tk) => {
    setLoading(true);
    try {
      const [bk, bl] = await Promise.all([listBookings(tk), listBlocks()]);
      setBookings(bk);
      setBlocks(bl);
    } catch {
      toast.error("Session expired. Please log in again.");
      setToken(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { if (token) refresh(token); }, [token, refresh]);

  const login = async (e) => {
    e.preventDefault();
    try {
      const { token: tk } = await staffLogin(creds.email, creds.password);
      setToken(tk);
      toast.success("Welcome back, StreamVans staff.");
    } catch {
      toast.error("Invalid credentials. Use the demo login shown below.");
    }
  };

  const addBlock = async (e) => {
    e.preventDefault();
    if (!block.date) return toast.error("Choose a date to block.");
    try {
      await createBlock(token, block);
      setBlock((b) => ({ ...b, note: "" }));
      toast.success("Vehicle / time slot blocked.");
      refresh(token);
    } catch {
      toast.error("Could not add block.");
    }
  };

  const removeBlock = async (id) => {
    try { await deleteBlock(token, id); toast.success("Block removed."); refresh(token); }
    catch { toast.error("Could not remove block."); }
  };

  const changeStatus = async (id, status) => {
    try {
      await updateBookingStatus(token, id, status);
      setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status } : b)));
      toast.success(`Booking ${id} → ${status}`);
    } catch { toast.error("Could not update status."); }
  };

  const resourceLabel = (rid) => RESOURCES.find((r) => r.id === rid)?.label || rid;

  const resend = async (id) => {
    setResendingId(id);
    try {
      await resendConfirmation(token, id);
      toast.success(`Confirmation email re-sent for ${id}.`);
    } catch {
      toast.error("Could not resend confirmation.");
    } finally {
      setResendingId(null);
    }
  };

  const todays = bookings.filter((b) => b.date === todayStr());

  return (
    <section id="staff" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="reveal max-w-2xl">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Staff Portal</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Staff login &amp; booking dashboard
          </h2>
          <p className="mt-4 text-ink/70">
            Staff can view all bookings, update statuses, block vehicles and check availability.
            Authentication is handled securely server-side with JWT.
          </p>
        </div>

        {!token ? (
          <form onSubmit={login} className="reveal mt-8 max-w-md bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8">
            <div className="flex items-center gap-2 text-navy">
              <Lock className="h-5 w-5 text-bright" />
              <h3 className="font-heading font-bold text-lg">Staff Login</h3>
            </div>
            <label className="mt-5 flex flex-col gap-1.5 text-sm font-medium text-ink">
              Staff Email
              <input type="email" required placeholder="you@streamvans.com" className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-bright focus:ring-2 focus:ring-bright/20" value={creds.email} onChange={(e) => setCreds((c) => ({ ...c, email: e.target.value }))} />
            </label>
            <label className="mt-4 flex flex-col gap-1.5 text-sm font-medium text-ink">
              Password
              <input type="password" required placeholder="Enter your password" className="rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-bright focus:ring-2 focus:ring-bright/20" value={creds.password} onChange={(e) => setCreds((c) => ({ ...c, password: e.target.value }))} />
            </label>
            <button type="submit" className="mt-6 w-full bg-brand hover:bg-navy text-white font-semibold px-5 py-3 rounded-xl transition-colors">Login</button>
            <p className="mt-3 text-xs text-ink/50">{STAFF_LOGIN_HINT}</p>
          </form>
        ) : (
          <div className="reveal mt-8 space-y-7">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 text-navy">
                <LayoutDashboard className="h-5 w-5 text-bright" />
                <h3 className="font-heading font-bold text-xl">Bookings &amp; Vehicle Blocks</h3>
                {loading && <Loader2 className="h-4 w-4 animate-spin text-bright" />}
              </div>
              <button onClick={() => setToken(null)} className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors">
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[
                { label: "Total Bookings", value: bookings.length },
                { label: "Confirmed", value: bookings.filter((b) => b.status === "Confirmed").length },
                { label: "Awaiting Payment", value: bookings.filter((b) => b.status === "Awaiting Payment").length },
                { label: "Active Blocks", value: blocks.length },
              ].map((s) => (
                <div key={s.label} className="bg-sky rounded-xl p-4">
                  <div className="font-heading font-extrabold text-2xl text-brand">{s.value}</div>
                  <div className="text-xs text-ink/60 mt-0.5">{s.label}</div>
                </div>
              ))}
            </div>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6" data-testid="todays-bookings-widget">
              <div className="flex items-center gap-2 text-navy mb-4">
                <CalendarCheck className="h-5 w-5 text-bright" />
                <h4 className="font-heading font-semibold">Today&rsquo;s Bookings &mdash; {todayStr()}</h4>
                <span className="ml-auto text-xs font-semibold bg-sky text-brand px-2.5 py-1 rounded-full" data-testid="todays-bookings-count">{todays.length}</span>
              </div>
              {todays.length === 0 ? (
                <p className="text-sm text-ink/50">No bookings scheduled for today.</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {todays.map((b) => (
                    <li key={b.id} className="flex items-center justify-between gap-3 py-3 flex-wrap" data-testid={`today-booking-${b.id}`}>
                      <div className="min-w-0">
                        <div className="font-medium text-ink text-sm truncate">
                          {b.customerName} <span className="text-brand font-semibold">&middot; {b.id}</span>
                        </div>
                        <div className="text-xs text-ink/60 mt-0.5">
                          {b.slot.split(" ")[0]} &bull; {b.package} &bull; {gbp(b.total)} &bull; {b.status}
                        </div>
                      </div>
                      <button
                        onClick={() => resend(b.id)}
                        disabled={resendingId === b.id}
                        data-testid={`resend-confirmation-${b.id}`}
                        className="inline-flex items-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition-colors"
                      >
                        {resendingId === b.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                        Resend confirmation
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <form onSubmit={addBlock} className="bg-white rounded-2xl border border-slate-100 shadow-card p-6">
              <div className="flex items-center gap-2 text-navy mb-4">
                <Ban className="h-5 w-5 text-bright" />
                <h4 className="font-heading font-semibold">Block a vehicle / service time</h4>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink lg:col-span-2">
                  Resource
                  <select className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" value={block.resource} onChange={(e) => setBlock((b) => ({ ...b, resource: e.target.value }))}>
                    {RESOURCES.map((r) => (<option key={r.id} value={r.id}>{r.label}</option>))}
                  </select>
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  Date
                  <input type="date" min={todayStr()} className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" value={block.date} onChange={(e) => setBlock((b) => ({ ...b, date: e.target.value }))} />
                </label>
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">
                  Slot
                  <select className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" value={block.slot} onChange={(e) => setBlock((b) => ({ ...b, slot: e.target.value }))}>
                    {TIME_SLOTS.map((s) => (<option key={s}>{s}</option>))}
                  </select>
                </label>
                <button type="submit" className="inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-4 py-2.5 rounded-lg transition-colors">
                  <Plus className="h-4 w-4" /> Add Block
                </button>
              </div>
              <input className="mt-3 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-bright" placeholder="Note: maintenance, private booking, driver unavailable..." value={block.note} onChange={(e) => setBlock((b) => ({ ...b, note: e.target.value }))} />

              {blocks.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {blocks.map((b) => (
                    <span key={b.id} className="inline-flex items-center gap-2 bg-rose-50 text-rose-700 text-xs font-medium px-3 py-1.5 rounded-full">
                      {resourceLabel(b.resource)} • {b.date} • {b.slot.split(" ")[0]}
                      <button onClick={() => removeBlock(b.id)} className="hover:text-rose-900"><Trash2 className="h-3.5 w-3.5" /></button>
                    </span>
                  ))}
                </div>
              )}
            </form>

            <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="bg-navy text-white text-left">
                      {["Booking ID", "Date", "Slot", "Service", "Customer", "Total", "Status", "Action"].map((h) => (
                        <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.length === 0 ? (
                      <tr><td colSpan={8} className="px-4 py-10 text-center text-ink/50">No bookings yet. Create one in the booking section above.</td></tr>
                    ) : (
                      bookings.map((b) => (
                        <tr key={b.id} className="border-t border-slate-100 hover:bg-slate-50">
                          <td className="px-4 py-3 font-medium text-brand whitespace-nowrap">{b.id}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{b.date}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{b.slot.split(" ")[0]}</td>
                          <td className="px-4 py-3">{b.package}</td>
                          <td className="px-4 py-3 whitespace-nowrap">{b.customerName}</td>
                          <td className="px-4 py-3 font-medium whitespace-nowrap">{gbp(b.total)}</td>
                          <td className="px-4 py-3">
                            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${b.status === "Confirmed" ? "bg-emerald-50 text-emerald-700" : b.status === "Cancelled" ? "bg-rose-50 text-rose-700" : "bg-amber-50 text-amber-700"}`}>{b.status}</span>
                          </td>
                          <td className="px-4 py-3">
                            <select value={b.status} onChange={(e) => changeStatus(b.id, e.target.value)} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-bright">
                              <option>Awaiting Payment</option>
                              <option>Confirmed</option>
                              <option>Cancelled</option>
                            </select>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <p className="flex items-center gap-2 text-xs text-ink/50">
              <ShieldAlert className="h-4 w-4" /> Bookings &amp; blocks are stored securely in the database and synced across devices.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
