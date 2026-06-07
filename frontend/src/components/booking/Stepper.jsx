import { CheckCircle2 } from "lucide-react";
import { STEPS } from "./bookingShared";

export default function Stepper({ step }) {
  return (
    <div className="flex items-center justify-between gap-1 sm:gap-2" data-testid="booking-stepper">
      {STEPS.map((s, i) => {
        const active = step === s.n;
        const done = step > s.n;
        const Icon = s.icon;
        let circle = "bg-white border-slate-200 text-slate-400";
        if (done) circle = "bg-brand border-brand text-white";
        else if (active) circle = "bg-bright border-bright text-white shadow-brand";
        let label = "text-slate-400";
        if (active) label = "text-brand";
        else if (done) label = "text-navy";
        return (
          <div key={s.n} className="flex items-center flex-1 last:flex-none">
            <div className="flex flex-col items-center gap-1.5" data-testid={`step-indicator-${s.n}`}>
              <div className={`h-9 w-9 sm:h-10 sm:w-10 rounded-full flex items-center justify-center border-2 transition-colors ${circle}`}>
                {done ? <CheckCircle2 className="h-5 w-5" /> : <Icon className="h-4 w-4 sm:h-5 sm:w-5" />}
              </div>
              <span className={`hidden sm:block text-[11px] font-semibold ${label}`}>{s.label}</span>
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
