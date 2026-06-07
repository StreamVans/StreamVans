import { BRAND, gbp } from "../../mock";

// Collect the dynamic pricing fields from form state into the API payload shape.
export const buildFields = (form) => ({
  rentalPeriod: form.rentalPeriod, quantity: form.quantity, excessWaiver: form.excessWaiver,
  extraMiles: form.extraMiles, hours: form.hours, miles: form.miles, days: form.days,
  months: form.months, extraDrops: form.extraDrops, stairs: form.stairs,
});

// Per-step validation. Returns true when the step may be advanced/submitted.
export const validateStep = (step, { pkg, form, avail }) => {
  switch (step) {
    case 1: return !!pkg;
    case 2: return !!form.pickup.trim();
    case 3: return !!form.bookingDate && (!avail || avail.free);
    case 4: return !!(form.customerName.trim() && form.email.trim() && form.phone.trim());
    case 6: return form.termsAccepted && form.privacyAccepted && form.insuranceAccepted && form.accuracyAccepted;
    default: return true;
  }
};

export const stepError = (step, form) => {
  switch (step) {
    case 1: return "Please select a service package.";
    case 2: return "Please enter the pickup / start address.";
    case 3: return form.bookingDate ? "That slot isn't available — pick another date/slot." : "Please choose a booking date.";
    case 4: return "Please enter your name, email and phone number.";
    case 6: return "Please accept all policies and agreements to continue.";
    default: return "Please complete this step.";
  }
};

// Build the plain-text booking receipt & agreement that the customer can download.
export const buildReceiptText = (b) => [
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
