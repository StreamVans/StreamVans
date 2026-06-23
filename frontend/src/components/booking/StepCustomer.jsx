import { Field, inputCls } from "./bookingShared";
import { isValidEmail, isValidUKPhone, sanitizeEmail, sanitizePhone } from "../../lib/validators";

const errCls = "rounded-lg border border-red-400 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-red-500 focus:ring-2 focus:ring-red-400/20 transition-shadow w-full";

export default function StepCustomer({ form, set }) {
  const emailErr = form.email && !isValidEmail(form.email);
  const phoneErr = form.phone && !isValidUKPhone(form.phone);
  return (
    <div className="space-y-5" data-testid="booking-step-4">
      <h3 className="font-heading font-bold text-xl text-navy">4. Your details</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Full Name">
          <input data-testid="booking-name" className={inputCls} placeholder="Enter full name" value={form.customerName} onChange={(e) => set("customerName", e.target.value)} />
        </Field>
        <Field label="Email Address">
          <input data-testid="booking-email" type="email" className={emailErr ? errCls : inputCls} placeholder="customer@email.com" value={form.email} onChange={(e) => set("email", sanitizeEmail(e.target.value))} />
          {emailErr && <span data-testid="booking-email-error" className="text-xs text-red-500 mt-1 block">Enter a valid email address.</span>}
        </Field>
        <Field label="Phone / WhatsApp">
          <input data-testid="booking-phone" inputMode="tel" className={phoneErr ? errCls : inputCls} placeholder="07123 456789" value={form.phone} onChange={(e) => set("phone", sanitizePhone(e.target.value))} />
          {phoneErr && <span data-testid="booking-phone-error" className="text-xs text-red-500 mt-1 block">Enter a valid UK phone number.</span>}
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
