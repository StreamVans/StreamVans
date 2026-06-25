import { useState, useEffect, useCallback } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { adminAvailability } from "../../api";

const todayStr = () => new Date().toISOString().slice(0, 10);
const shortSlot = (s) => s.replace(/\s\d.*$/, ""); // "Morning 08:00–12:00" -> "Morning"

export default function AvailabilityAdmin({ token }) {
  const [date, setDate] = useState(todayStr());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setRows(await adminAvailability(token, date));
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [token, date]);

  useEffect(() => { load(); }, [load]);

  const slotLabels = rows[0]?.slots?.map((s) => s.slot) || [];

  return (
    <div className="space-y-5" data-testid="staff-availability">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-2 text-navy">
          <CalendarDays className="h-5 w-5 text-bright" />
          <h3 className="font-heading font-bold text-lg">Fleet capacity (admin only)</h3>
          {loading && <Loader2 className="h-4 w-4 animate-spin text-bright" />}
        </div>
        <label className="text-sm font-medium text-ink flex items-center gap-2">
          Date
          <input data-testid="availability-date" type="date" value={date} onChange={(e) => setDate(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-bright focus:ring-2 focus:ring-bright/20" />
        </label>
      </div>

      <p className="text-xs text-ink/50">Capacity, booked and remaining units per vehicle per time slot. These numbers are internal — customers only ever see "Available" or "Fully booked".</p>

      <div className="overflow-x-auto rounded-2xl border border-slate-100 shadow-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 text-left text-ink/60">
              <th className="px-4 py-3 font-semibold">Service • Vehicle</th>
              {slotLabels.map((s) => (<th key={s} className="px-4 py-3 font-semibold text-center">{shortSlot(s)}</th>))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-slate-100" data-testid={`availability-row-${r.id}`}>
                <td className="px-4 py-3 font-medium text-navy">{r.label}</td>
                {r.slots.map((s) => {
                  const full = s.remaining <= 0;
                  return (
                    <td key={s.slot} className="px-4 py-3 text-center">
                      {full ? (
                        <span className="inline-block rounded-full bg-rose-50 text-rose-700 text-xs font-semibold px-2.5 py-1">Fully booked</span>
                      ) : (
                        <span className="inline-block rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold px-2.5 py-1">
                          {s.booked}/{s.capacity} • {s.remaining} left
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={slotLabels.length + 1} className="px-4 py-8 text-center text-ink/50">No data for this date.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
