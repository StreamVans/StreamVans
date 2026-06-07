import { Field, inputCls } from "./bookingShared";

export default function StepCustomer({ form, set }) {
  return (
    <div className="space-y-5" data-testid="booking-step-4">
      <h3 className="font-heading font-bold text-xl text-navy">4. Your details</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Full Name">
          <input data-testid="booking-name" className={inputCls} placeholder="Enter full name" value={form.customerName} onChange={(e) => set("customerName", e.target.value)} />
        </Field>
        <Field label="Email Address">
          <input data-testid="booking-email" type="email" className={inputCls} placeholder="customer@email.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field label="Phone / WhatsApp">
          <input data-testid="booking-phone" className={inputCls} placeholder="+44..." value={form.phone} onChange={(e) => set("phone", e.target.value)} />
        </Field>
        <Field label="Booking Created By">
          <select data-testid="booking-createdby" className={inputCls} value={form.createdBy} onChange={(e) => set("createdBy", e.target.value)}>
            <option>Customer online</option><option>Staff on behalf of customer</option>
          </select>
        </Field>
      </div>
    </div>
  );
}
