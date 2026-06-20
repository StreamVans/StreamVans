import { CATEGORIES } from "../../mock";
import { Field, inputCls } from "./bookingShared";
import VehiclePreview from "../common/VehiclePreview";

export default function StepService({ form, set, packages }) {
  const selected = packages.find((p) => p.id === form.packageId);
  return (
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
      <VehiclePreview pkg={selected} />
    </div>
  );
}
