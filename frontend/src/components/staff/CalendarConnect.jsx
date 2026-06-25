import { useState, useEffect, useCallback } from "react";
import { CalendarCheck, Loader2, Link2, Unplug, CheckCircle2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { calendarStatus, calendarLogin, calendarDisconnect } from "../../api";

export default function CalendarConnect({ token }) {
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setStatus(await calendarStatus(token));
    } catch {
      setStatus({ configured: false, connected: false });
    }
  }, [token]);

  useEffect(() => {
    refresh();
    const params = new URLSearchParams(window.location.search);
    const cal = params.get("calendar");
    if (cal === "connected") toast.success("Google Calendar connected — bookings will now auto-sync.");
    if (cal === "error") toast.error("Couldn't connect Google Calendar. Please try again.");
    if (cal) {
      params.delete("calendar");
      const qs = params.toString();
      window.history.replaceState({}, "", window.location.pathname + (qs ? `?${qs}` : ""));
    }
  }, [refresh]);

  const connect = async () => {
    setBusy(true);
    try {
      const { authorization_url } = await calendarLogin(token, window.location.origin);
      window.location.href = authorization_url;
    } catch {
      toast.error("Google Calendar isn't configured on the server.");
      setBusy(false);
    }
  };

  const disconnect = async () => {
    setBusy(true);
    try {
      await calendarDisconnect(token);
      toast.success("Google Calendar disconnected.");
      await refresh();
    } catch {
      toast.error("Failed to disconnect.");
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;
  const connected = status.connected;

  return (
    <div data-testid="calendar-connect" className="rounded-2xl border border-slate-100 shadow-card bg-white p-5 flex flex-wrap items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <div className={`h-11 w-11 rounded-xl flex items-center justify-center ${connected ? "bg-emerald-50 text-emerald-600" : "bg-sky text-brand"}`}>
          <CalendarCheck className="h-5 w-5" />
        </div>
        <div>
          <p className="font-heading font-bold text-navy flex items-center gap-2">
            Google Calendar
            {connected && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
          </p>
          {connected ? (
            <p className="text-sm text-ink/60" data-testid="calendar-connected-email">Connected{status.email ? ` as ${status.email}` : ""} — every new booking auto-creates an event.</p>
          ) : status.configured ? (
            <p className="text-sm text-ink/60">Connect once so every new booking automatically appears on your calendar.</p>
          ) : (
            <p className="text-sm text-amber-600 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5" /> Not configured on the server.</p>
          )}
        </div>
      </div>

      {connected ? (
        <button data-testid="calendar-disconnect-btn" onClick={disconnect} disabled={busy}
          className="inline-flex items-center gap-2 text-sm font-semibold text-rose-600 hover:text-rose-700 border border-rose-200 hover:bg-rose-50 px-4 py-2.5 rounded-xl transition-colors disabled:opacity-60">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unplug className="h-4 w-4" />} Disconnect
        </button>
      ) : (
        <button data-testid="calendar-connect-btn" onClick={connect} disabled={busy || !status.configured}
          className="inline-flex items-center gap-2 bg-brand hover:bg-navy text-white text-sm font-semibold px-5 py-2.5 rounded-xl transition-colors disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Link2 className="h-4 w-4" />} Connect Google Calendar
        </button>
      )}
    </div>
  );
}
