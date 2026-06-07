import { Field, inputCls } from "./bookingShared";
import DynamicFields from "./DynamicFields";

export default function StepDetails({ form, set, pkg }) {
  return (
    <div className="space-y-5" data-testid="booking-step-2">
      <h3 className="font-heading font-bold text-xl text-navy">2. Addresses & service details</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Pickup / Start Address">
          <input data-testid="booking-pickup" className={inputCls} placeholder="Pickup address" value={form.pickup} onChange={(e) => set("pickup", e.target.value)} />
        </Field>
        <Field label="Drop-off / Destination Address">
          <input data-testid="booking-dropoff" className={inputCls} placeholder="Drop-off address, if applicable" value={form.dropoff} onChange={(e) => set("dropoff", e.target.value)} />
        </Field>
      </div>
      <DynamicFields pkg={pkg} form={form} set={set} />
      <Field label="Booking Notes">
        <textarea data-testid="booking-notes" rows={3} className={inputCls} placeholder="Add item list, access details, parking, special requests, etc." value={form.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
    </div>
  );
}
