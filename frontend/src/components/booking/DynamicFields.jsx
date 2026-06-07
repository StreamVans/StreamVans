import { Field, inputCls } from "./bookingShared";

const NumField = ({ label, value, onChange, min = 0, placeholder }) => (
  <Field label={label}>
    <input type="number" min={min} placeholder={placeholder} className={inputCls} value={value} onChange={onChange} />
  </Field>
);

const rentalUnit = (period) => {
  if (period === "Weekly") return "weeks";
  if (period === "Monthly") return "months";
  return "days";
};

const stairsField = (form, set) => (
  <NumField key="stairs" label="Flights of stairs (£25 each)" value={form.stairs} onChange={(e) => set("stairs", e.target.value)} />
);

function rentalFields(form, set) {
  const items = [
    <Field key="period" label="Rental Period">
      <select className={inputCls} value={form.rentalPeriod} onChange={(e) => set("rentalPeriod", e.target.value)}>
        <option>Daily</option><option>Weekly</option><option>Monthly</option>
      </select>
    </Field>,
    <NumField key="qty" label={`Number of ${rentalUnit(form.rentalPeriod)}`} min={1} value={form.quantity} onChange={(e) => set("quantity", e.target.value)} />,
  ];
  if (form.rentalPeriod === "Daily") {
    items.push(<NumField key="miles" label="Extra miles over 200/day (£0.25/mi)" value={form.extraMiles} onChange={(e) => set("extraMiles", e.target.value)} />);
  }
  items.push(
    <label key="waiver" className="flex items-center gap-3 text-sm font-medium text-ink rounded-lg border border-slate-200 px-3.5 py-2.5 cursor-pointer">
      <input type="checkbox" className="accent-brand h-4 w-4" checked={form.excessWaiver} onChange={(e) => set("excessWaiver", e.target.checked)} />
      Add Excess Waiver (£12/day)
    </label>
  );
  return items;
}

const hourlyFields = (form, set, pkg) => [
  <NumField key="hours" label={`Hours (min ${pkg.minHours})`} min={pkg.minHours} placeholder={String(pkg.minHours)} value={form.hours} onChange={(e) => set("hours", e.target.value)} />,
  stairsField(form, set),
];

function perMileFields(form, set, pkg) {
  const items = [<NumField key="miles" label="Loaded miles (one way)" value={form.miles} onChange={(e) => set("miles", e.target.value)} />];
  if (pkg.type === "perMileDrops") {
    items.push(<NumField key="drops" label={`Extra drops (£${pkg.perDrop} each)`} value={form.extraDrops} onChange={(e) => set("extraDrops", e.target.value)} />);
  }
  if (pkg.id?.startsWith("rem")) items.push(stairsField(form, set));
  return items;
}

const dailyFields = (form, set) => [
  <NumField key="days" label="Number of days" min={1} value={form.days} onChange={(e) => set("days", e.target.value)} />,
];

const contractFields = (form, set) => [
  <NumField key="months" label="Contract length (months, min 3)" min={3} value={form.months} onChange={(e) => set("months", e.target.value)} />,
];

const fixedFields = (form, set, pkg) => [
  <div key="info" className="sm:col-span-2 rounded-lg bg-sky px-4 py-3 text-sm text-ink/70">
    Fixed price package{pkg.fixed ? ` — £${pkg.fixed} excl. VAT.` : "."}
  </div>,
];

const BUILDERS = {
  rental: rentalFields,
  hourly: hourlyFields,
  perMile: perMileFields,
  perMileDrops: perMileFields,
  daily: dailyFields,
  contract: contractFields,
  fixed: fixedFields,
};

// Renders the pricing-option inputs relevant to the selected package type.
export default function DynamicFields({ pkg, form, set }) {
  if (!pkg) return null;
  const builder = BUILDERS[pkg.type];
  const fields = builder ? builder(form, set, pkg) : [];
  if (!fields.length) return null;
  return (
    <div className="rounded-xl bg-slate-50 border border-slate-100 p-5">
      <p className="text-sm font-semibold text-navy mb-3">Service details & pricing options</p>
      <div className="grid sm:grid-cols-2 gap-4">{fields}</div>
    </div>
  );
}
