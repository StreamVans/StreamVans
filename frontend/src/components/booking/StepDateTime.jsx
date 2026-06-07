import { CheckCircle2, AlertTriangle } from "lucide-react";
import { TIME_SLOTS } from "../../mock";
import { Field, inputCls, todayStr } from "./bookingShared";

export default function StepDateTime({ form, set, avail }) {
  return (
    <div className="space-y-5" data-testid="booking-step-3">
      <h3 className="font-heading font-bold text-xl text-navy">3. Choose date & time</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Booking Date">
          <input data-testid="booking-date" type="date" min={todayStr()} className={inputCls} value={form.bookingDate} onChange={(e) => set("bookingDate", e.target.value)} />
        </Field>
        <Field label="Time Slot">
          <select data-testid="booking-slot" className={inputCls} value={form.timeSlot} onChange={(e) => set("timeSlot", e.target.value)}>
            {TIME_SLOTS.map((s) => (<option key={s}>{s}</option>))}
          </select>
        </Field>
      </div>
      {avail && (
        <div data-testid="booking-availability" className={`flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm ${avail.free ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
          {avail.free ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
          {avail.free ? "Selected resource is available for this slot." : "Not available — please choose another date/slot."}
        </div>
      )}
    </div>
  );
}
