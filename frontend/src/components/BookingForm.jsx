/* eslint-disable */
import { useState, useMemo, useEffect, useRef } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, Receipt, Loader2 } from "lucide-react";
import { getPackages, findPackage, computeQuote, gbp, VAT_RATE, BRAND } from "../mock";
import { createBooking, createCheckout, fetchAvailability, notifyBookingStarted } from "../api";
import { EMPTY } from "./booking/bookingShared";
import Stepper from "./booking/Stepper";
import StepService from "./booking/StepService";
import StepDetails from "./booking/StepDetails";
import StepDateTime from "./booking/StepDateTime";
import StepCustomer from "./booking/StepCustomer";
import StepReview from "./booking/StepReview";
import StepPayment from "./booking/StepPayment";
import StepConfirmation from "./booking/StepConfirmation";
import BookingSummary from "./booking/BookingSummary";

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

  const scrollTop = () => {
    const el = document.getElementById("booking");
    if (el) window.scrollTo({ top: el.offsetTop - 90, behavior: "smooth" });
  };

  const next = () => {
    if (!stepValid(step)) return toast.error(stepError(step));
    setStep((s) => Math.min(7, s + 1));
    scrollTop();
  };
  const back = () => { setStep((s) => Math.max(1, s - 1)); scrollTop(); };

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
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">Book in 7 simple steps</h2>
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
            {step === 1 && <StepService form={form} set={set} packages={packages} />}
            {step === 2 && <StepDetails form={form} set={set} pkg={pkg} />}
            {step === 3 && <StepDateTime form={form} set={set} avail={avail} />}
            {step === 4 && <StepCustomer form={form} set={set} />}
            {step === 5 && <StepReview form={form} pkg={pkg} quote={quote} vat={vat} total={total} />}
            {step === 6 && <StepPayment form={form} set={set} />}
            {step === 7 && confirmed && (
              <StepConfirmation confirmed={confirmed} paying={paying} payOnline={payOnline} downloadReceipt={downloadReceipt} reset={reset} />
            )}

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

          <BookingSummary pkg={pkg} quote={quote} vat={vat} total={total} />
        </div>
      </div>
    </section>
  );
}
