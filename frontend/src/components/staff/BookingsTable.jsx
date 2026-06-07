import { gbp } from "../../mock";

const HEADERS = ["Booking ID", "Date", "Slot", "Service", "Customer", "Total", "Status", "Action"];

function statusBadgeCls(status) {
  if (status === "Confirmed") return "bg-emerald-50 text-emerald-700";
  if (status === "Cancelled") return "bg-rose-50 text-rose-700";
  return "bg-amber-50 text-amber-700";
}

export default function BookingsTable({ bookings, changeStatus }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-100 shadow-card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-navy text-white text-left">
              {HEADERS.map((h) => (<th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>))}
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
                    <span className={`text-xs font-semibold px-2.5 py-1 rounded-full whitespace-nowrap ${statusBadgeCls(b.status)}`}>{b.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <select value={b.status} onChange={(e) => changeStatus(b.id, e.target.value)} data-testid={`status-select-${b.id}`} className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-bright">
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
  );
}
