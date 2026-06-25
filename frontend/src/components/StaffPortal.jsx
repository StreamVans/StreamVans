/* eslint-disable */
import { useState, useEffect, useCallback } from "react";
import { toast } from "sonner";
import { LogOut, LayoutDashboard, ShieldAlert, Loader2, Truck, FileText, PoundSterling, CalendarDays } from "lucide-react";
import { RESOURCES, TIME_SLOTS } from "../mock";
import { staffLogin, listBookings, updateBookingStatus, listBlocks, createBlock, deleteBlock, resendConfirmation } from "../api";
import StaffLogin from "./staff/StaffLogin";
import StatsCards from "./staff/StatsCards";
import TodaysBookings from "./staff/TodaysBookings";
import BlockManager from "./staff/BlockManager";
import BookingsTable from "./staff/BookingsTable";
import DriversAdmin from "./staff/DriversAdmin";
import JobsAdmin from "./staff/JobsAdmin";
import PayoutsAdmin from "./staff/PayoutsAdmin";
import ReportingAdmin from "./staff/ReportingAdmin";
import DisputesAdmin from "./staff/DisputesAdmin";
import AvailabilityAdmin from "./staff/AvailabilityAdmin";
import CalendarConnect from "./staff/CalendarConnect";

const todayStr = () => new Date().toISOString().slice(0, 10);

export default function StaffPortal() {
  const [token, setToken] = useState(() => localStorage.getItem("sv_staff_token"));
  const [creds, setCreds] = useState({ email: "", password: "" });
  const [block, setBlock] = useState({ resource: RESOURCES[0].id, date: "", slot: TIME_SLOTS[0], note: "" });
  const [bookings, setBookings] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [resendingId, setResendingId] = useState(null);
  const [tab, setTab] = useState("drivers");

  const logout = useCallback(() => {
    localStorage.removeItem("sv_staff_token");
    setToken(null);
  }, []);

  const refresh = useCallback(async (tk) => {
    setLoading(true);
    try {
      const [bk, bl] = await Promise.all([listBookings(tk), listBlocks()]);
      setBookings(bk);
      setBlocks(bl);
    } catch {
      toast.error("Session expired. Please log in again.");
      logout();
    } finally {
      setLoading(false);
    }
  }, [logout]);

  useEffect(() => { if (token) refresh(token); }, [token, refresh]);

  const login = async (e) => {
    e.preventDefault();
    try {
      const { token: tk } = await staffLogin(creds.email, creds.password);
      localStorage.setItem("sv_staff_token", tk);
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

  const today = todayStr();
  const todays = bookings.filter((b) => b.date === today);

  return (
    <section id="staff" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Staff Portal</p>
          <h1 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Staff login &amp; booking dashboard
          </h1>
          <p className="mt-4 text-ink/70">
            Staff can view all bookings, update statuses, block vehicles and check availability.
            Authentication is handled securely server-side with JWT.
          </p>
        </div>

        {!token ? (
          <StaffLogin creds={creds} setCreds={setCreds} onLogin={login} />
        ) : (
          <div className="mt-8 space-y-7">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div className="flex items-center gap-2 text-navy">
                <LayoutDashboard className="h-5 w-5 text-bright" />
                <h3 className="font-heading font-bold text-xl">Owner Dashboard</h3>
                {loading && <Loader2 className="h-4 w-4 animate-spin text-bright" />}
              </div>
              <button onClick={logout} data-testid="staff-logout" className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-4 py-2.5 rounded-lg hover:bg-slate-50 transition-colors">
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>

            <CalendarConnect token={token} />

            <div className="flex flex-wrap gap-1 border-b border-slate-100">
              {[
                { id: "overview", label: "Overview", icon: LayoutDashboard },
                { id: "bookings", label: "Bookings & Blocks", icon: LayoutDashboard },
                { id: "availability", label: "Availability", icon: CalendarDays },
                { id: "drivers", label: "Driver Verification", icon: Truck },
                { id: "jobs", label: "Job Posts", icon: FileText },
                { id: "payouts", label: "Escrow & Payouts", icon: PoundSterling },
                { id: "disputes", label: "Disputes", icon: ShieldAlert },
              ].map((t) => (
                <button key={t.id} onClick={() => setTab(t.id)} data-testid={`staff-tab-${t.id}`}
                  className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${tab === t.id ? "border-brand text-brand" : "border-transparent text-ink/50 hover:text-ink"}`}>
                  <t.icon className="h-4 w-4" /> {t.label}
                </button>
              ))}
            </div>

            {tab === "overview" && <ReportingAdmin token={token} />}
            {tab === "bookings" && (
              <div className="space-y-7">
                <StatsCards bookings={bookings} blocks={blocks} />
                <TodaysBookings today={today} todays={todays} resend={resend} resendingId={resendingId} />
                <BlockManager block={block} setBlock={setBlock} addBlock={addBlock} blocks={blocks} removeBlock={removeBlock} />
                <BookingsTable bookings={bookings} changeStatus={changeStatus} />
              </div>
            )}
            {tab === "drivers" && <DriversAdmin token={token} />}
            {tab === "availability" && <AvailabilityAdmin token={token} />}
            {tab === "jobs" && <JobsAdmin token={token} />}
            {tab === "payouts" && <PayoutsAdmin token={token} />}
            {tab === "disputes" && <DisputesAdmin token={token} />}

            <p className="flex items-center gap-2 text-xs text-ink/50">
              <ShieldAlert className="h-4 w-4" /> All data is stored securely in the database and synced across devices.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
