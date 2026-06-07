/* eslint-disable react-hooks/set-state-in-effect */
import { useState, useMemo, useEffect } from "react";
import { toast } from "sonner";
import { Download, CreditCard, Building2, MapPin, CheckCircle2, AlertTriangle, Receipt, Loader2 } from "lucide-react";
import {
  CATEGORIES, getPackages, findPackage, computeQuote, gbp, VAT_RATE, TIME_SLOTS, BRAND,
} from "../mock";
import { createBooking, createCheckout, fetchAvailability } from "../api";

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

const Field = ({ label, children }) => (
  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">{label}{children}</label>
);

const inputCls =
  "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 transition-shadow";

export default function BookingForm() {
  const [form, setForm] = useState(EMPTY);
  const [confirmed, setConfirmed] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [paying, setPaying] = useState(false);
  const [avail, setAvail] = useState(null); // {free:bool}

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

  const allAgreed = form.termsAccepted && form.privacyAccepted && form.insuranceAccepted && form.accuracyAccepted;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!pkg) return toast.error("Please select a service package.");
    if (!form.bookingDate) return toast.error("Please choose a booking date.");
    if (!allAgreed) return toast.error("Please accept all policies and agreements to continue.");
    if (avail && !avail.free) return toast.error("That resource is not available for the selected date/slot.");

    setSubmitting(true);
    try {
      const payload = {
        customerName: form.customerName, email: form.email, phone: form.phone,
        createdBy: form.createdBy, category: form.category, packageId: form.packageId,
        fields: {
          rentalPeriod: form.rentalPeriod, quantity: form.quantity, excessWaiver: form.excessWaiver,
          extraMiles: form.extraMiles, hours: form.hours, miles: form.miles, days: form.days,
          months: form.months, extraDrops: form.extraDrops, stairs: form.stairs,
        },
        bookingDate: form.bookingDate, timeSlot: form.timeSlot,
        pickup: form.pickup, dropoff: form.dropoff, notes: form.notes,
        paymentChoice: form.paymentChoice,
        termsAccepted: form.termsAccepted, privacyAccepted: form.privacyAccepted,
        insuranceAccepted: form.insuranceAccepted, accuracyAccepted: form.accuracyAccepted,
      };
      const booking = await createBooking(payload);
      setConfirmed(booking);
      toast.success(`Booking ${booking.id} created!`, { description: `Total to pay: ${gbp(booking.total)}` });
      const el = document.getElementById("booking");
      window.scrollTo({ top: el.offsetTop - 80, behavior: "smooth" });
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

  const reset = () => { setForm(EMPTY); setConfirmed(null); setAvail(null); };

  return (
    <section id="booking" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="text-center max-w-2xl mx-auto reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Online Booking</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Book online and get your total price
          </h2>
          <p className="mt-4 text-ink/70">
            The system calculates VAT, checks availability, shows payment options, records
            policy acceptance and generates a downloadable receipt &amp; agreement.
          </p>
        </div>

        <div className="mt-12 grid lg:grid-cols-[1.6fr_1fr] gap-8 items-start">
          <form onSubmit={handleSubmit} className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-8 space-y-6">
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Customer Full Name">
                <input required className={inputCls} placeholder="Enter full name" value={form.customerName} onChange={(e) => set("customerName", e.target.value)} />
              </Field>
              <Field label="Email Address">
                <input required type="email" className={inputCls} placeholder="customer@email.com" value={form.email} onChange={(e) => set("email", e.target.value)} />
              </Field>
              <Field label="Phone / WhatsApp">
                <input required className={inputCls} placeholder="+44..." value={form.phone} onChange={(e) => set("phone", e.target.value)} />
              </Field>
              <Field label="Booking Created By">
                <select className={inputCls} value={form.createdBy} onChange={(e) => set("createdBy", e.target.value)}>
                  <option>Customer online</option><option>Staff on behalf of customer</option>
                </select>
              </Field>
              <Field label="Service Category">
                <select className={inputCls} value={form.category} onChange={(e) => set("category", e.target.value)}>
                  {CATEGORIES.map((c) => (<option key={c}>{c}</option>))}
                </select>
              </Field>
              <Field label="Service / Vehicle Package">
                <select className={inputCls} value={form.packageId} onChange={(e) => set("packageId", e.target.value)}>
                  {packages.map((p) => (<option key={p.id} value={p.id}>{p.name}</option>))}
                </select>
              </Field>
              <Field label="Booking Date">
                <input required type="date" min={todayStr()} className={inputCls} value={form.bookingDate} onChange={(e) => set("bookingDate", e.target.value)} />
              </Field>
              <Field label="Time Slot">
                <select className={inputCls} value={form.timeSlot} onChange={(e) => set("timeSlot", e.target.value)}>
                  {TIME_SLOTS.map((s) => (<option key={s}>{s}</option>))}
                </select>
              </Field>
              <Field label="Pickup / Start Address">
                <input required className={inputCls} placeholder="Pickup address" value={form.pickup} onChange={(e) => set("pickup", e.target.value)} />
              </Field>
              <Field label="Drop-off / Destination Address">
                <input className={inputCls} placeholder="Drop-off address, if applicable" value={form.dropoff} onChange={(e) => set("dropoff", e.target.value)} />
              </Field>
            </div>

            <DynamicFields pkg={pkg} form={form} set={set} />

            <Field label="Booking Notes">
              <textarea rows={3} className={inputCls} placeholder="Add item list, access details, parking, special requests, etc." value={form.notes} onChange={(e) => set("notes", e.target.value)} />
            </Field>

            <fieldset className="rounded-xl border border-slate-200 p-5">
              <legend className="px-2 text-sm font-semibold text-navy">Payment Choice</legend>
              <div className="space-y-2.5">
                {[
                  { v: "Pay online", icon: CreditCard, label: "Pay online by card (Stripe)" },
                  { v: "Bank transfer", icon: Building2, label: "Pay by bank transfer" },
                  { v: "Pay on site", icon: MapPin, label: "Pay on site / staff to confirm" },
                ].map((opt) => (
                  <label key={opt.v} className={`flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer transition-colors ${form.paymentChoice === opt.v ? "border-bright bg-sky" : "border-slate-200 hover:bg-slate-50"}`}>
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
              <legend className="px-2 text-sm font-semibold text-navy">Policies &amp; Agreement Acceptance</legend>
              <div className="space-y-2.5 text-sm text-ink/80">
                {[
                  ["termsAccepted", "I have read and accept the StreamVans Terms & Conditions."],
                  ["privacyAccepted", "I consent to StreamVans processing my booking data under the Privacy Notice."],
                  ["insuranceAccepted", "I understand the insurance, excess, mileage, cancellation and damage terms."],
                  ["accuracyAccepted", "I confirm the booking details and declared goods information are accurate."],
                ].map(([k, label]) => (
                  <label key={k} className="flex items-start gap-3 cursor-pointer">
                    <input type="checkbox" className="mt-0.5 accent-brand h-4 w-4" checked={form[k]} onChange={(e) => set(k, e.target.checked)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap gap-3">
              <button type="submit" disabled={submitting} className="btn-shimmer inline-flex items-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-6 py-3.5 rounded-xl transition-colors shadow-brand">
                {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Receipt className="h-5 w-5" />}
                Confirm Booking &amp; Generate Receipt
              </button>
              <button type="button" onClick={reset} className="inline-flex items-center gap-2 border border-slate-200 text-ink font-semibold px-6 py-3.5 rounded-xl hover:bg-slate-50 transition-colors">
                Reset
              </button>
            </div>
          </form>

          <aside className="reveal lg:sticky lg:top-24 bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-7">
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
                    <strong className="font-heading text-2xl text-brand">{gbp(total)}</strong>
                  </div>
                </div>
              </>
            ) : (
              <p className="mt-4 text-sm text-ink/50">Select a service to see your quote.</p>
            )}

            {avail && (
              <div className={`mt-4 flex items-center gap-2 rounded-lg px-3.5 py-2.5 text-sm ${avail.free ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
                {avail.free ? <CheckCircle2 className="h-4 w-4" /> : <AlertTriangle className="h-4 w-4" />}
                {avail.free ? "Selected resource is available for this slot." : "Not available — please choose another date/slot."}
              </div>
            )}

            {confirmed ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-xl bg-sky px-4 py-3 text-sm text-ink/80">
                  <div className="flex items-center gap-2 text-brand font-semibold"><CheckCircle2 className="h-4 w-4" /> Booking {confirmed.id}</div>
                  <p className="mt-1">Status: {confirmed.status} • Total {gbp(confirmed.total)}</p>
                </div>
                {confirmed.paymentChoice === "Pay online" && confirmed.paymentStatus !== "paid" && (
                  <button onClick={payOnline} disabled={paying} className="w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-5 py-3 rounded-xl transition-colors">
                    {paying ? <Loader2 className="h-4 w-4 animate-spin" /> : <CreditCard className="h-4 w-4" />} Pay Online {gbp(confirmed.total)}
                  </button>
                )}
                <button onClick={() => downloadReceipt(confirmed)} className="w-full inline-flex items-center justify-center gap-2 border border-slate-200 text-ink font-semibold px-5 py-3 rounded-xl hover:bg-slate-50 transition-colors">
                  <Download className="h-4 w-4" /> Download Receipt &amp; Agreement
                </button>
                <p className="text-xs text-ink/50 text-center">An email confirmation will be sent automatically once an email provider is connected.</p>
              </div>
            ) : (
              <p className="mt-5 text-xs text-ink/50">
                Complete the form and accept the agreements to confirm your booking and unlock
                payment &amp; receipt download.
              </p>
            )}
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
      <p className="text-sm font-semibold text-navy mb-3">Service details &amp; pricing options</p>
      <div className="grid sm:grid-cols-2 gap-4">{fields}</div>
    </div>
  );
}
