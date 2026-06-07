import { Field, inputCls } from "./bookingShared";

// Renders the pricing-option inputs relevant to the selected package type.
export default function DynamicFields({ pkg, form, set }) {
  if (!pkg) return null;
  const cls = inputCls;
  const fields = [];

  if (pkg.type === "rental") {
    let unit = "months";
    if (form.rentalPeriod === "Daily") unit = "days";
    else if (form.rentalPeriod === "Weekly") unit = "weeks";
    fields.push(
      <Field key="period" label="Rental Period">
        <select className={cls} value={form.rentalPeriod} onChange={(e) => set("rentalPeriod", e.target.value)}>
          <option>Daily</option><option>Weekly</option><option>Monthly</option>
        </select>
      </Field>,
      <Field key="qty" label={`Number of ${unit}`}>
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
