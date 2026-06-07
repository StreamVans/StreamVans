/* eslint-disable */
import { useState, useMemo, useEffect, useRef } from "react";
import { toast } from "sonner";
import {
  Download, CreditCard, Building2, MapPin, CheckCircle2, AlertTriangle, Receipt, Loader2,
  ChevronLeft, ChevronRight, Package as PackageIcon, CalendarDays, User, ClipboardCheck, Wallet, PartyPopper,
} from "lucide-react";
import {
  CATEGORIES, getPackages, findPackage, computeQuote, gbp, VAT_RATE, TIME_SLOTS, BRAND,
} from "../mock";
import { createBooking, createCheckout, fetchAvailability, notifyBookingStarted } from "../api";

const todayStr = () => new Date().toISOString().slice(0, 10);

const EMPTY = {
  customerName: "", email: "", phone: "", createdBy: "Customer online",
  category: CATEGORIES[0], packageId: "", bookingDate: "", timeSlot: TIME_SLOTS[0],
  pickup: "", dropoff: "", notes: "",
  rentalPeriod: "Daily", quantity: 1, excessWaiver: false, extraMiles: 0,
  hours: "", miles: "", days: 1, months: 3, extraDrops: 0, stairs: 0,
  paymentChoice: "Pay online",
  termsAccepted: false, privacyAccepted: false, insuranceAccepted: false, accuracyAccepted: false,
};

const STEPS = [
  { n: 1, label: "Service", icon: PackageIcon },
  { n: 2, label: "Details", icon: MapPin },
  { n: 3, label: "Date & Time", icon: CalendarDays },
  { n: 4, label: "Your Info", icon: User },
  { n: 5, label: "Review", icon: ClipboardCheck },
  { n: 6, label: "Payment", icon: Wallet },
  { n: 7, label: "Done", icon: PartyPopper },
];

const Field = ({ label, children }) => (
  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">{label}{children}</label>
);

const inputCls =
  "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 transition-shadow";

function Stepper({ step }) {
  return (
    <div className="flex items-center justify-between gap-1 sm:gap-2" data-testid="booking-stepper">
      {STEPS.map((s, i) => {
        const active = step === s.n;
        const done = step > s.n;
        const Icon = s.icon;
        return (
          <div key={s.n} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1.5" data-testid={`step-indicator-${s.n}`}>
              <div className={`h-9 w-9 sm:h-10 sm:w-10 rounded-full flex items-center justify-center border-2 transition-colors ${
                done ? "bg-brand border-brand text-white" : active ? "bg-bright border-bright text-white shadow-brand" : "bg-white border-slate-200 text-slate-400"
              }`}>
                {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-4 w-4 sm:h-5 sm:w-5" />}
              </div>
              <span className={`hidden sm:block text-[11px] font-semibold ${active ? "text-brand" : done ? "text-navy" : "text-slate-400"}`}>{s.label}</span>
            </div>
            {i < STEPS.length - 1 && (
              <div className={`flex-1 h-0.5 mx-1 sm:mx-2 rounded-full ${step > s.n ? "bg-brand" : "bg-slate-200"}`} />
            )}
          </div>
        );
      })}
    </div>
  );
}

const ReviewRow = ({ label, value }) => (
  <div className="flex justify-between gap-4 py-1.5 border-b border-slate-100 last:border-0">
    <span className="text-ink/60">{label}</span>
    <span className="font-medium text-ink text-right">{value || "—"}</span>
  </div>
);

export default function BookingForm() {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(EMPTY);
  const [confirmed, setConfirmed] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [avail, setAvail] = useState(null); // {free:bool}
  const startedRef = useRef(false);

  const packages = useMemo(() => getPackages(form.category), [form.category]);
  const pkg = useMemo(() => findPackage(form.category, form.packageId), [form.category, form.packageId]);

  useEffect(() => {
    if (packages.length && !packages.find((p) => p.id === form.packageId)) {
      setForm((f) => ({ ...f, packageId: packages[0].id }));
    }
  }, [packages]);

  const quote = useMemo(() => computeQuote(pkg, form), [pkg, form]);
  const vat = +(quote.subtotal * VAT_RATE).toFixed(2);
  const total = +(quote.subtotal + vat).toFixed(2);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const buildFields = () => ({
    rentalPeriod: form.rentalPeriod, quantity: form.quantity, excessWaiver: form.excessWaiver,
    extraMiles: form.extraMiles, hours: form.hours, miles: form.miles, days: form.days,
    months: form.months, extraDrops: form.extraDrops, stairs: form.stairs,
  });

  // live availability check
  useEffect(() => {
    if (!pkg || !form.bookingDate) { setAvail(null); return; }
    let active = true;
    fetchAvailability(form.bookingDate)
      .then((data) => {
        if (!active) return;
        const r = data.find((x) => x.id === pkg.resource);
        setAvail({ free: r ? r.freeSlots.includes(form.timeSlot) : true });
      })
      .catch(() => active && setAvail(null));
    return () => { active = false; };
  }, [pkg, form.bookingDate, form.timeSlot]);

  // Abandoned-cart signal: notify admin once the customer reaches Review
  useEffect(() => {
    if (step >= 5 && !confirmed && !startedRef.current && pkg && form.email) {
      startedRef.current = true;
      notifyBookingStarted({
        customerName: form.customerName, email: form.email, phone: form.phone,
        category: form.category, packageId: form.packageId, fields: buildFields(),
        bookingDate: form.bookingDate, timeSlot: form.timeSlot,
        pickup: form.pickup, dropoff: form.dropoff, notes: form.notes,
        paymentChoice: form.paymentChoice,
      });
    }
  }, [step]);

  const allAgreed = form.termsAccepted && form.privacyAccepted && form.insuranceAccepted && form.accuracyAccepted;

  const stepValid = (s) => {
    switch (s) {
      case 1: return !!pkg;
      case 2: return !!form.pickup.trim();
      case 3: return !!form.bookingDate && (!avail || avail.free);
      case 4: return !!(form.customerName.trim() && form.email.trim() && form.phone.trim());
      case 6: return allAgreed;
      default: return true;
    }
  };

  const stepError = (s) => {
    switch (s) {
      case 1: return "Please select a service package.";
      case 2: return "Please enter the pickup / start address.";
      case 3: return !form.bookingDate ? "Please choose a booking date." : "That slot isn't available — pick another date/slot.";
      case 4: return "Please enter your name, email and phone number.";
      case 6: return "Please accept all policies and agreements to continue.";
      default: return "Please complete this step.";
    }
  };

  const next = () => {
    if (!stepValid(step)) return toast.error(stepError(step));
    setStep((s) => Math.min(7, s + 1));
    scrollTop();
  };
  const back = () => { setStep((s) => Math.max(1, s - 1)); scrollTop(); };

  const scrollTop = () => {
    const el = document.getElementById("booking");
    if (el) window.scrollTo({ top: el.offsetTop - 90, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    if (!stepValid(6)) return toast.error(stepError(6));
    if (avail && !avail.free) return toast.error("That resource is not available for the selected date/slot.");
    setSubmitting(true);
    try {
      const payload = {
        customerName: form.customerName, email: form.email, phone: form.phone,
        createdBy: form.createdBy, category: form.category, packageId: form.packageId,
        fields: buildFields(),
        bookingDate: form.bookingDate, timeSlot: form.timeSlot,
        pickup: form.pickup, dropoff: form.dropoff, notes: form.notes,
        paymentChoice: form.paymentChoice,
        termsAccepted: form.termsAccepted, privacyAccepted: form.privacyAccepted,
        insuranceAccepted: form.insuranceAccepted, accuracyAccepted: form.accuracyAccepted,
      };
      const booking = await createBooking(payload);
      setConfirmed(booking);
      setStep(7);
      scrollTop();
      toast.success(`Booking ${booking.id} created!`, { description: `Total to pay: ${gbp(booking.total)}` });
    } catch (err) {
      const msg = err?.response?.data?.detail || "Could not create booking. Please try again.";
      toast.error(typeof msg === "string" ? msg : "Booking failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const payOnline = async () => {
    if (!confirmed) return;
    setPaying(true);
    try {
      const { url } = await createCheckout(confirmed.id);
      if (url) window.location.href = url;
      else toast.error("Could not start payment.");
    } catch (err) {
      toast.error("Payment could not be started. Please try again.");
      setPaying(false);
    }
  };

  const downloadReceipt = (b) => {
    const lines = [
      "STREAMVANS LTD — BOOKING RECEIPT & AGREEMENT",
      "============================================",
      `Booking ID: ${b.id}`,
      `Created: ${new Date(b.createdAt).toLocaleString("en-GB")}`,
      `Created by: ${b.createdBy}`, "",
      "CUSTOMER",
      `  Name:  ${b.customerName}`, `  Email: ${b.email}`, `  Phone: ${b.phone}`, "",
      "SERVICE",
      `  Category: ${b.category}`, `  Package:  ${b.package}`,
      `  Date:     ${b.date}`, `  Slot:     ${b.slot}`,
      `  Pickup:   ${b.pickup || "-"}`, `  Drop-off: ${b.dropoff || "-"}`,
      `  Notes:    ${b.notes || "-"}`, "",
      "QUOTE BREAKDOWN",
      ...b.breakdown.map((x) => `  ${x.label}: ${gbp(x.amount)}`),
      `  Subtotal (excl. VAT): ${gbp(b.subtotal)}`,
      `  VAT @ 20%:            ${gbp(b.vat)}`,
      `  TOTAL TO PAY:         ${gbp(b.total)}`, "",
      "PAYMENT",
      `  Method: ${b.paymentChoice}`,
      `  Status: ${b.paymentStatus || "unpaid"}`,
      `  Bank:   ${BRAND.bank.name} | Sort ${BRAND.bank.sort} | Acc ${BRAND.bank.account}`,
      `  Reference: ${b.id}`, "",
      "AGREEMENT",
      "  Customer accepted Terms & Conditions, Privacy Notice, Insurance/Excess/",
      "  Mileage/Cancellation terms, and confirmed accuracy of booking & goods info.", "",
      `${BRAND.name} | ${BRAND.phone} | ${BRAND.email} | ${BRAND.website}`, `${BRAND.base}`,
    ].join("\n");
    const blob = new Blob([lines], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `StreamVans-Receipt-${b.id}.txt`; a.click();
    URL.revokeObjectURL(url);
    toast.success("Receipt & agreement downloaded.");
  };

  const reset = () => { setForm(EMPTY); setConfirmed(null); setAvail(null); setStep(1); startedRef.current = false; };

  return (
    <section id="booking" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Online Booking</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Book in 7 simple steps
          </h2>
          <p className="mt-4 text-ink/70">
            Pick your service, check live availability, see your total price with VAT, accept the
            agreement and pay securely — your receipt is generated instantly.
          </p>
        </div>

        <div className="mt-10 max-w-3xl mx-auto reveal">
          <Stepper step={step} />
        </div>

        <div className="mt-8 grid lg:grid-cols-[1.6fr_1fr] gap-8 items-start">
          <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8" data-testid="booking-wizard-panel">

            {/* STEP 1 — SERVICE */}
            {step === 1 && (
              <div className="space-y-5" data-testid="booking-step-1">
                <h3 className="font-heading font-bold text-xl text-navy">1. Choose your service</h3>
                <Field label="Service Category">
                  <select data-testid="booking-category" className={inputCls} value={form.category} onChange={(e) => set("category", e.target.value)}>
                    {CATEGORIES.map((c) => (<option key={c}>{c}</option>))}
                  </select>
                </Field>
                <div className="grid gap-3">
                  {packages.map((p) => (
                    <label key={p.id} data-testid={`booking-package-${p.id}`}
                      className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 cursor-pointer transition-colors ${form.packageId === p.id ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"}`}>
                      <input type="radio" name="package" className="mt-1 accent-brand" checked={form.packageId === p.id} onChange={() => set("packageId", p.id)} />
                      <div>
                        <div className="font-semibold text-ink text-sm">{p.name}</div>
                        {p.best && <div className="text-xs text-ink/60 mt-0.5">{p.best}</div>}
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* STEP 2 — DETAILS */}
            {step === 2 && (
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
            )}

            {/* STEP 3 — DATE & TIME */}
            {step === 3 && (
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
            )}

            {/* STEP 4 — CUSTOMER */}
            {step === 4 && (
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
            )}

            {/* STEP 5 — REVIEW */}
            {step === 5 && (
              <div className="space-y-5" data-testid="booking-step-5">
                <h3 className="font-heading font-bold text-xl text-navy">5. Review your booking</h3>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-5 text-sm">
                  <ReviewRow label="Service" value={`${form.category} — ${pkg?.name || ""}`} />
                  <ReviewRow label="Pickup" value={form.pickup} />
                  <ReviewRow label="Drop-off" value={form.dropoff} />
                  <ReviewRow label="Date & Slot" value={`${form.bookingDate} • ${form.timeSlot}`} />
                  <ReviewRow label="Name" value={form.customerName} />
                  <ReviewRow label="Email" value={form.email} />
                  <ReviewRow label="Phone" value={form.phone} />
                  <ReviewRow label="Notes" value={form.notes} />
                </div>
                <div className="rounded-xl border border-slate-100 p-5 text-sm">
                  {quote.breakdown.map((b, i) => (
                    <div key={`${b.label}-${i}`} className="flex justify-between gap-3 py-1">
                      <span className="text-ink/70">{b.label}</span>
                      <span className="font-medium text-ink whitespace-nowrap">{gbp(b.amount)}</span>
                    </div>
                  ))}
                  <div className="mt-2 pt-2 border-t border-slate-100 flex justify-between"><span className="text-ink/70">VAT @ 20%</span><strong>{gbp(vat)}</strong></div>
                  <div className="mt-1 flex justify-between items-center"><span className="font-heading font-semibold text-navy">Total to Pay</span><strong className="font-heading text-xl text-brand">{gbp(total)}</strong></div>
                </div>
              </div>
            )}

            {/* STEP 6 — PAYMENT */}
            {step === 6 && (
              <div className="space-y-5" data-testid="booking-step-6">
                <h3 className="font-heading font-bold text-xl text-navy">6. Payment & agreement</h3>
                <fieldset className="rounded-xl border border-slate-200 p-5">
                  <legend className="px-2 text-sm font-semibold text-navy">Payment Choice</legend>
                  <div className="space-y-2.5">
                    {[
                      { v: "Pay online", icon: CreditCard, label: "Pay online by card (Stripe)" },
                      { v: "Bank transfer", icon: Building2, label: "Pay by bank transfer" },
                      { v: "Pay on site", icon: MapPin, label: "Pay on site / staff to confirm" },
                    ].map((opt) => (
                      <label key={opt.v} data-testid={`payment-choice-${opt.v.replace(/\s/g, "-").toLowerCase()}`}
                        className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${form.paymentChoice === opt.v ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"}`}>
                        <input type="radio" name="paymentChoice" className="accent-brand" checked={form.paymentChoice === opt.v} onChange={() => set("paymentChoice", opt.v)} />
                        <opt.icon className="h-4 w-4 text-brand" />
                        <span className="text-sm text-ink">{opt.label}</span>
                      </label>
                    ))}
                  </div>
                  {form.paymentChoice === "Bank transfer" && (
                    <div className="mt-3 rounded-lg bg-sky px-4 py-3 text-sm text-ink/80">
                      <strong className="text-brand">Bank Transfer Details</strong>
                      <p className="mt-1">Account Name: {BRAND.bank.name}<br />Sort Code: {BRAND.bank.sort}<br />Account Number: {BRAND.bank.account}<br />Reference: use your Booking ID after submission.</p>
                    </div>
                  )}
                </fieldset>

                <fieldset className="rounded-xl border border-slate-200 p-5">
                  <legend className="px-2 text-sm font-semibold text-navy">Policies & Agreement Acceptance</legend>
                  <div className="space-y-2.5 text-sm text-ink/80">
                    {[
                      ["termsAccepted", "I have read and accept the StreamVans Terms & Conditions."],
                      ["privacyAccepted", "I consent to StreamVans processing my booking data under the Privacy Notice."],
                      ["insuranceAccepted", "I understand the insurance, excess, mileage, cancellation and damage terms."],
                      ["accuracyAccepted", "I confirm the booking details and declared goods information are accurate."],
                    ].map(([k, label]) => (
                      <label key={k} data-testid={`agree-${k}`} className="flex items-start gap-3 cursor-pointer">
                        <input type="checkbox" className="mt-0.5 accent-brand h-4 w-4" checked={form[k]} onChange={(e) => set(k, e.target.checked)} />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
              </div>
            )}

            {/* STEP 7 — CONFIRMATION */}
            {step === 7 && confirmed && (
              <div className="space-y-5 text-center" data-testid="booking-step-7">
                <div className="mx-auto h-16 w-16 rounded-full bg-emerald-50 flex items-center justify-center">
                  <CheckCircle2 className="h-9 w-9 text-emerald-600" />
                </div>
                <div>
                  <h3 className="font-heading font-bold text-2xl text-navy">Booking confirmed!</h3>
                  <p className="mt-2 text-ink/70">Your booking reference is <strong className="text-brand" data-testid="confirmation-ref">{confirmed.id}</strong>. A confirmation email is on its way.</p>
                </div>
                <div className="rounded-xl bg-sky px-5 py-4 text-sm text-ink/80 text-left max-w-md mx-auto">
                  <div className="flex justify-between py-1"><span>Status</span><strong>{confirmed.status}</strong></div>
                  <div className="flex justify-between py-1"><span>Payment method</span><strong>{confirmed.paymentChoice}</strong></div>
                  <div className="flex justify-between py-1"><span>Total</span><strong className="text-brand">{gbp(confirmed.total)}</strong></div>
                </div>
                <div className="flex flex-col items-center gap-3 max-w-md mx-auto">
                  {confirmed.paymentChoice === "Pay online" && confirmed.paymentStatus !== "paid" && (
                    <button data-testid="pay-online-btn" onClick={payOnline} disabled={paying} className="btn-shimmer w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-5 py-3.5 rounded-xl transition-colors shadow-brand">
                      {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pay Online {gbp(confirmed.total)}
                    </button>
                  )}
                  {confirmed.paymentChoice === "Bank transfer" && (
                    <div className="w-full rounded-lg bg-slate-50 border border-slate-100 px-4 py-3 text-sm text-ink/80 text-left">
                      <strong className="text-brand">Bank Transfer</strong>
                      <p className="mt-1">{BRAND.bank.name} • Sort {BRAND.bank.sort} • Acc {BRAND.bank.account}<br />Reference: <strong>{confirmed.id}</strong></p>
                    </div>
                  )}
                  <button data-testid="download-receipt-btn" onClick={() => downloadReceipt(confirmed)} className="w-full inline-flex items-center justify-center gap-2 border border-slate-200 text-ink font-semibold px-5 py-3.5 rounded-xl hover:bg-slate-50 transition-colors">
                    <Download className="h-4 w-4" /> Download Receipt & Agreement
                  </button>
                  <button data-testid="book-another-btn" onClick={reset} className="text-sm text-brand font-semibold hover:underline">Make another booking</button>
                </div>
              </div>
            )}

            {/* NAV */}
            {step < 7 && (
              <div className="mt-8 flex items-center justify-between gap-3 pt-5 border-t border-slate-100">
                <button type="button" onClick={back} disabled={step === 1}
                  data-testid="booking-back-btn"
                  className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-5 py-3 rounded-xl hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
                  <ChevronLeft className="h-4 w-4" /> Back
                </button>
                {step < 6 ? (
                  <button type="button" onClick={next} data-testid="booking-next-btn"
                    className="btn-shimmer inline-flex items-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-6 py-3 rounded-xl transition-colors shadow-brand">
                    Continue <ChevronRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button type="button" onClick={handleSubmit} disabled={submitting} data-testid="booking-confirm-btn"
                    className="btn-shimmer inline-flex items-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-6 py-3 rounded-xl transition-colors shadow-brand">
                    {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Receipt className="h-5 w-5" />}
                    Confirm Booking
                  </button>
                )}
              </div>
            )}
          </div>

          {/* SUMMARY ASIDE */}
          <aside className="reveal lg:sticky lg:top-24 bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-7" data-testid="booking-summary">
            <h3 className="font-heading font-bold text-lg text-navy">Booking Summary</h3>
            {pkg ? (
              <>
                <div className="mt-4 space-y-2 text-sm">
                  {quote.breakdown.length === 0 && <p className="text-ink/50">Add service details to see your quote.</p>}
                  {quote.breakdown.map((b, i) => (
                    <div key={`${b.label}-${i}`} className="flex justify-between gap-3">
                      <span className="text-ink/70">{b.label}</span>
                      <span className="font-medium text-ink whitespace-nowrap">{gbp(b.amount)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 border-t border-slate-100 pt-4 space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-ink/70">Subtotal excl. VAT</span><strong className="text-ink">{gbp(quote.subtotal)}</strong></div>
                  <div className="flex justify-between"><span className="text-ink/70">VAT at 20%</span><strong className="text-ink">{gbp(vat)}</strong></div>
                  <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                    <span className="font-heading font-semibold text-navy">Total to Pay</span>
                    <strong className="font-heading text-2xl text-brand" data-testid="summary-total">{gbp(total)}</strong>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm text-ink/50">Select a service to see your quote.</p>
            )}
            <p className="mt-5 text-xs text-ink/50">
              VAT is calculated automatically. Availability is checked live and a downloadable
              receipt & agreement is generated once you confirm.
            </p>
          </aside>
        </div>
      </div>
    </section>
  );
}

function DynamicFields({ pkg, form, set }) {
  if (!pkg) return null;
  const cls = inputCls;
  const fields = [];

  if (pkg.type === "rental") {
    fields.push(
      <Field key="period" label="Rental Period">
        <select className={cls} value={form.rentalPeriod} onChange={(e) => set("rentalPeriod", e.target.value)}>
          <option>Daily</option><option>Weekly</option><option>Monthly</option>
        </select>
      </Field>,
      <Field key="qty" label={`Number of ${form.rentalPeriod === "Daily" ? "days" : form.rentalPeriod === "Weekly" ? "weeks" : "months"}`}>
        <input type="number" min={1} className={cls} value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />
      </Field>
    );
    if (form.rentalPeriod === "Daily") {
      fields.push(
        <Field key="miles" label="Extra miles over 200/day (£0.25/mi)">
          <input type="number" min={0} className={cls} value={form.extraMiles} onChange={(e) => set("extraMiles", e.target.value)} />
        </Field>
      );
    }
    fields.push(
      <label key="waiver" className="flex items-center gap-3 text-sm font-medium text-ink rounded-lg border border-slate-200 px-3.5 py-2.5 cursor-pointer">
        <input type="checkbox" className="accent-brand h-4 w-4" checked={form.excessWaiver} onChange={(e) => set("excessWaiver", e.target.checked)} />
        Add Excess Waiver (£12/day)
      </label>
    );
  }
  if (pkg.type === "hourly") {
    fields.push(
      <Field key="hours" label={`Hours (min ${pkg.minHours})`}>
        <input type="number" min={pkg.minHours} placeholder={String(pkg.minHours)} className={cls} value={form.hours} onChange={(e) => set("hours", e.target.value)} />
      </Field>,
      <Field key="stairs" label="Flights of stairs (£25 each)">
        <input type="number" min={0} className={cls} value={form.stairs} onChange={(e) => set("stairs", e.target.value)} />
      </Field>
    );
  }
  if (pkg.type === "perMile" || pkg.type === "perMileDrops") {
    fields.push(
      <Field key="miles" label="Loaded miles (one way)">
        <input type="number" min={0} className={cls} value={form.miles} onChange={(e) => set("miles", e.target.value)} />
      </Field>
    );
    if (pkg.type === "perMileDrops") {
      fields.push(
        <Field key="drops" label={`Extra drops (£${pkg.perDrop} each)`}>
          <input type="number" min={0} className={cls} value={form.extraDrops} onChange={(e) => set("extraDrops", e.target.value)} />
        </Field>
      );
    }
    if (pkg.id?.startsWith("rem")) {
      fields.push(
        <Field key="stairs" label="Flights of stairs (£25 each)">
          <input type="number" min={0} className={cls} value={form.stairs} onChange={(e) => set("stairs", e.target.value)} />
        </Field>
      );
    }
  }
  if (pkg.type === "daily") {
    fields.push(
      <Field key="days" label="Number of days">
        <input type="number" min={1} className={cls} value={form.days} onChange={(e) => set("days", e.target.value)} />
      </Field>
    );
  }
  if (pkg.type === "contract") {
    fields.push(
      <Field key="months" label="Contract length (months, min 3)">
        <input type="number" min={3} className={cls} value={form.months} onChange={(e) => set("months", e.target.value)} />
      </Field>
    );
  }
  if (pkg.type === "fixed") {
    fields.push(
      <div key="info" className="sm:col-span-2 rounded-lg bg-sky px-4 py-3 text-sm text-ink/70">
        Fixed price package{pkg.fixed ? ` — £${pkg.fixed} excl. VAT.` : "."}
      </div>
    );
  }

  if (!fields.length) return null;
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-100 p-5">
      <p className="text-sm font-semibold text-navy mb-3">Service details & pricing options</p>
      <div className="grid sm:grid-cols-2 gap-4">{fields}</div>
    </div>
  );
}
