/* eslint-disable */
import { useState, useMemo, useEffect } from "react";
import { ChevronLeft, ChevronRight, Check, X, CalendarDays, Loader2 } from "lucide-react";
import { TIME_SLOTS } from "../mock";
import { fetchAvailability } from "../api";

const DOW = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const todayStr = () => new Date().toISOString().slice(0, 10);
const fmt = (d) => d.toISOString().slice(0, 10);

// Pure date helper: build the day cells (with leading blanks) for a month grid.
function buildMonthCells(year, month) {
  const startIdx = (new Date(year, month, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const arr = [];
  for (let i = 0; i < startIdx; i++) arr.push(null);
  for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
  return arr;
}

function dayCellClass({ isSel, isPast }) {
  if (isSel) return "bg-brand text-white shadow-brand";
  if (isPast) return "text-slate-300 cursor-not-allowed";
  return "text-ink hover:bg-sky";
}

export default function Availability() {
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [availability, setAvailability] = useState([]);
  const [loading, setLoading] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => {
    const d = new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchAvailability(selectedDate)
      .then((data) => { if (active) setAvailability(data); })
      .catch(() => { if (active) setAvailability([]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [selectedDate]);

  const monthName = new Date(viewMonth.y, viewMonth.m, 1).toLocaleDateString("en-GB", {
    month: "long", year: "numeric",
  });

  const cells = useMemo(() => buildMonthCells(viewMonth.y, viewMonth.m), [viewMonth]);

  const shiftMonth = (dir) => {
    setViewMonth((v) => {
      const d = new Date(v.y, v.m + dir, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  };

  return (
    <section id="availability" className="py-20 sm:py-24 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-12 items-start">
        <div className="reveal">
          <p className="text-bright font-semibold uppercase tracking-wider text-sm">Availability Calendar</p>
          <h2 className="mt-2 font-heading font-extrabold text-3xl sm:text-4xl text-navy">
            Check service availability
          </h2>
          <p className="mt-4 text-ink/70 max-w-xl">
            Select a date to see whether each vehicle / service resource is free. Availability
            updates live with new bookings and staff vehicle blocks.
          </p>

          <div className="mt-7 bg-white rounded-2xl border border-slate-100 shadow-card p-5 max-w-sm">
            <div className="flex items-center justify-between">
              <button onClick={() => shiftMonth(-1)} className="h-9 w-9 rounded-lg hover:bg-sky flex items-center justify-center text-brand transition-colors" aria-label="Previous month">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <div className="font-heading font-semibold text-navy">{monthName}</div>
              <button onClick={() => shiftMonth(1)} className="h-9 w-9 rounded-lg hover:bg-sky flex items-center justify-center text-brand transition-colors" aria-label="Next month">
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-xs font-semibold text-ink/40">
              {DOW.map((d) => (<div key={d}>{d}</div>))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {cells.map((d, i) => {
                if (!d) return <div key={`empty-${i}`} />;
                const ds = fmt(d);
                const isSel = ds === selectedDate;
                const isToday = ds === todayStr();
                const isPast = ds < todayStr();
                return (
                  <button
                    key={ds}
                    onClick={() => !isPast && setSelectedDate(ds)}
                    disabled={isPast}
                    className={`aspect-square rounded-lg text-sm font-medium flex items-center justify-center transition-colors
                      ${dayCellClass({ isSel, isPast })}
                      ${isToday && !isSel ? "ring-1 ring-bright" : ""}`}
                  >
                    {d.getDate()}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="reveal bg-white rounded-2xl border border-slate-100 shadow-card p-6 sm:p-7">
          <div className="flex items-center gap-2 text-navy">
            <CalendarDays className="h-5 w-5 text-bright" />
            <h3 className="font-heading font-bold text-lg">
              {new Date(selectedDate + "T00:00:00").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}
            </h3>
          </div>

          {loading ? (
            <div className="mt-8 flex items-center justify-center text-ink/50">
              <Loader2 className="h-5 w-5 animate-spin mr-2" /> Loading availability...
            </div>
          ) : (
            <div className="mt-5 space-y-2.5">
              {availability.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-4 py-3">
                  <div>
                    <div className="font-medium text-ink text-sm">{r.label}</div>
                    <div className="text-xs text-ink/50">
                      {r.available ? `${r.freeSlots.length} of ${TIME_SLOTS.length} slots free` : "Fully booked"}
                    </div>
                  </div>
                  {r.available ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-full">
                      <Check className="h-3.5 w-3.5" /> Available
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 bg-rose-50 px-3 py-1.5 rounded-full">
                      <X className="h-3.5 w-3.5" /> Booked
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
          <a href="#booking" className="mt-6 w-full inline-flex items-center justify-center gap-2 bg-brand hover:bg-navy text-white font-semibold px-5 py-3.5 rounded-xl transition-colors">
            Book an available slot
          </a>
        </div>
      </div>
    </section>
  );
}
