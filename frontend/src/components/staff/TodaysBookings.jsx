import { CalendarCheck, Loader2, Send } from "lucide-react";
import { gbp } from "../../mock";

export default function TodaysBookings({ today, todays, resend, resendingId }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-card p-6" data-testid="todays-bookings-widget">
      <div className="flex items-center gap-2 text-navy mb-4">
        <CalendarCheck className="h-5 w-5 text-bright" />
        <h4 className="font-heading font-semibold">Today&rsquo;s Bookings &mdash; {today}</h4>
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
  );
}
