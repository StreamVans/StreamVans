import {
  CheckCircle2, Package as PackageIcon, MapPin, CalendarDays, User, ClipboardCheck, Wallet, PartyPopper,
} from "lucide-react";
import { CATEGORIES, TIME_SLOTS } from "../../mock";

export const todayStr = () => new Date().toISOString().slice(0, 10);

export const EMPTY = {
  customerName: "", email: "", phone: "", createdBy: "Customer online",
  category: CATEGORIES[0], packageId: "", bookingDate: "", timeSlot: TIME_SLOTS[0],
  pickup: "", dropoff: "", notes: "",
  rentalPeriod: "Daily", quantity: 1, excessWaiver: false, extraMiles: 0,
  hours: "", miles: "", days: 1, months: 3, extraDrops: 0, stairs: 0,
  paymentChoice: "Pay online",
  termsAccepted: false, privacyAccepted: false, insuranceAccepted: false, accuracyAccepted: false,
};

export const STEPS = [
  { n: 1, label: "Service", icon: PackageIcon },
  { n: 2, label: "Details", icon: MapPin },
  { n: 3, label: "Date & Time", icon: CalendarDays },
  { n: 4, label: "Your Info", icon: User },
  { n: 5, label: "Review", icon: ClipboardCheck },
  { n: 6, label: "Payment", icon: Wallet },
  { n: 7, label: "Done", icon: PartyPopper },
];

export const inputCls =
  "rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-ink outline-none focus:border-bright focus:ring-2 focus:ring-bright/20 transition-shadow";

export const Field = ({ label, children }) => (
  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink">{label}{children}</label>
);

export const ReviewRow = ({ label, value }) => (
  <div className="flex justify-between gap-4 py-1.5 border-b border-slate-100 last:border-0">
    <span className="text-ink/60">{label}</span>
    <span className="font-medium text-ink text-right">{value || "\u2014"}</span>
  </div>
);

export { CheckCircle2 };
