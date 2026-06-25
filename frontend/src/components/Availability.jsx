import { useState, useMemo } from "react";
import { Check, X, Loader2, CalendarCheck, ArrowRight, AlertTriangle } from "lucide-react";
import { RESOURCES, CATEGORIES, TIME_SLOTS } from "../mock";
import { checkAvailability } from "../api";

const todayStr = () => new Date().toISOString().slice(0, 10);
const vehicleName = (label) => label.split("\u2022").pop().trim();
const selectCls = "w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20";

export default function Availability() {
  const [category, setCategory] = useState(CATEGORIES[0]);
  const vehicles = useMemo(() => RESOURCES.filter((r) => r.category === category), [category]);
  const [resource, setResource] = useState(vehicles[0]?.id);
  const [date, setDate] = useState(todayStr());
  const [slot, setSlot] = useState(TIME_SLOTS[0]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null); // { available } | { error }

  const onCategory = (c) => {
    setCategory(c);
    setResource(RESOURCES.find((r) => r.category === c)?.id);
    setResult(null);
  };

  const check = async () => {
    if (!resource || !date || !slot) return;
    setLoading(true);
    setResult(null);
    try {
      const r = await checkAvailability({ category, resource, date, slot });
      setResult({ available: !!r.available });
    } catch {
      setResult({ error: true });
    } finally {
      setLoading(false);
    }
  };

  return (
    <section id="availability" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-center">
        <div className="reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Instant Availability</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Check StreamVans availability
          </h2>
          <p className="mt-4 text-ink/70 max-w-xl">
            Choose your preferred date and time — availability is confirmed instantly before you
            continue to booking. Pick your service, vehicle, date and time, and we'll check our
            fleet for you in seconds.
          </p>
          <ul className="mt-6 space-y-2.5 text-sm text-ink/75">
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-bright" /> Real-time fleet availability</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-bright" /> Fully insured, professional drivers</li>
            <li className="flex items-center gap-2"><Check className="h-4 w-4 text-bright" /> Transparent pricing with VAT shown at checkout</li>
          </ul>
        </div>

        <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-7">
          <div className="flex items-center gap-2 text-navy">
            <CalendarCheck className="h-5 w-5 text-bright" />
            <h3 className="font-heading font-bold text-lg">Book StreamVans</h3>
          </div>

          <div className="mt-5 space-y-4">
            <label className="block text-sm font-medium text-ink">
              Service
              <select data-testid="avail-service" className={`mt-1.5 ${selectCls}`} value={category} onChange={(e) => onCategory(e.target.value)}>
                {CATEGORIES.map((c) => (<option key={c} value={c}>{c}</option>))}
              </select>
            </label>

            <label className="block text-sm font-medium text-ink">
              Vehicle
              <select data-testid="avail-vehicle" className={`mt-1.5 ${selectCls}`} value={resource} onChange={(e) => { setResource(e.target.value); setResult(null); }}>
                {vehicles.map((v) => (<option key={v.id} value={v.id}>{vehicleName(v.label)}</option>))}
              </select>
            </label>

            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block text-sm font-medium text-ink">
                Date
                <input data-testid="avail-date" type="date" min={todayStr()} className={`mt-1.5 ${selectCls}`} value={date} onChange={(e) => { setDate(e.target.value); setResult(null); }} />
              </label>
              <label className="block text-sm font-medium text-ink">
                Preferred time
                <select data-testid="avail-time" className={`mt-1.5 ${selectCls}`} value={slot} onChange={(e) => { setSlot(e.target.value); setResult(null); }}>
                  {TIME_SLOTS.map((s) => (<option key={s} value={s}>{s}</option>))}
                </select>
              </label>
            </div>

            <button
              data-testid="avail-check-btn"
              onClick={check}
              disabled={loading}
              className="btn-shimmer w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy disabled:opacity-60 text-white font-semibold px-5 py-3.5 rounded-xl transition-colors shadow-brand"
            >
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <CalendarCheck className="h-5 w-5" />} Check Availability
            </button>
          </div>

          {result?.available === true && (
            <div data-testid="avail-result-available" className="mt-5 rounded-xl bg-emerald-50 border border-emerald-200 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-emerald-800">
                <Check className="h-4 w-4" /> Good news — this time is available.
              </p>
              <a href="#booking" data-testid="avail-continue" className="mt-3 w-full inline-flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 py-3 rounded-xl transition-colors">
                Continue to booking <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          )}

          {result?.available === false && (
            <div data-testid="avail-result-booked" className="mt-5 rounded-xl bg-rose-50 border border-rose-200 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-rose-800">
                <X className="h-4 w-4" /> Sorry, this date and time is fully booked.
              </p>
              <p className="mt-1 text-sm text-rose-700/90">Please choose another date or time, or request a manual quote.</p>
            </div>
          )}

          {result?.error && (
            <div data-testid="avail-result-error" className="mt-5 rounded-xl bg-amber-50 border border-amber-200 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-800">
                <AlertTriangle className="h-4 w-4" /> We couldn't check availability right now. Please try again.
              </p>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
