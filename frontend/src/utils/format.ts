import { colors } from "@/src/theme/theme";

export const gbp = (n?: number | null) => "£" + Number(n || 0).toFixed(2);

export const SERVICE_LABELS: Record<string, string> = {
  removals: "Removals",
  single_item: "Single Item Delivery",
  logistics: "Logistics Delivery",
  vehicle_transport: "Vehicle Transport",
  van_hire: "Van Hire",
  driving_school: "Driving School",
};

export const VEHICLE_LABELS: Record<string, string> = {
  small_car: "Small / Medium Car",
  transit: "Transit Van (LWB)",
  luton: "Luton Van (Tail Lift)",
  transporter: "Vehicle Transporter",
};

export const serviceLabel = (k?: string) => (k ? SERVICE_LABELS[k] || k : "");
export const vehicleLabel = (k?: string) => (k ? VEHICLE_LABELS[k] || k : "");

export type StatusMeta = { label: string; color: string; bg: string; icon: string };

export const STATUS: Record<string, StatusMeta> = {
  pending: { label: "Pending", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "ellipse-outline" },
  quoted: { label: "Quoted", color: colors.brand, bg: colors.brandTint, icon: "pricetag" },
  open: { label: "Open for bids", color: colors.brand, bg: colors.brandTint, icon: "megaphone" },
  deposit_paid: { label: "Deposit Paid", color: colors.success, bg: colors.successTint, icon: "card" },
  assigned: { label: "Driver Assigned", color: colors.brand, bg: colors.brandTint, icon: "person" },
  en_route: { label: "En Route", color: colors.accent, bg: colors.accentTint, icon: "navigate" },
  completed: { label: "Completed", color: colors.success, bg: colors.successTint, icon: "checkmark-done" },
  cancelled: { label: "Cancelled", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
};

export const statusMeta = (s?: string): StatusMeta =>
  (s && STATUS[s]) || { label: s || "—", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "ellipse-outline" };

export const DOC_STATUS: Record<string, StatusMeta> = {
  approved: { label: "Approved", color: colors.success, bg: colors.successTint, icon: "checkmark-circle" },
  submitted: { label: "Submitted", color: colors.brand, bg: colors.brandTint, icon: "cloud-done" },
  under_review: { label: "Under review", color: colors.warning, bg: colors.warningTint, icon: "time" },
  pending: { label: "Pending", color: colors.warning, bg: colors.warningTint, icon: "time" },
  rejected: { label: "Rejected", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  expired: { label: "Expired", color: colors.error, bg: colors.errorTint, icon: "alert-circle" },
  missing: { label: "Missing", color: colors.textMuted, bg: colors.surfaceSubtle, icon: "cloud-upload-outline" },
};

export const docStatusMeta = (s?: string | null): StatusMeta => DOC_STATUS[s || "missing"] || DOC_STATUS.missing;

/** Driver payout ledger states (see server PAYOUT_STATES). */
export const PAYOUT_STATUS: Record<string, StatusMeta> = {
  held: { label: "Held", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "lock-closed" },
  awaiting_approval: { label: "Awaiting approval", color: colors.warning, bg: colors.warningTint, icon: "hourglass" },
  due: { label: "Due", color: colors.accent, bg: colors.accentTint, icon: "cash" },
  paid: { label: "Completed", color: colors.success, bg: colors.successTint, icon: "checkmark-circle" },
  cancelled: { label: "Cancelled", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
};
export const payoutStatusMeta = (s?: string | null): StatusMeta =>
  (s && PAYOUT_STATUS[s]) || { label: s ? titleCase(s) : "—", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "ellipse-outline" };

export function formatDate(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateShort(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function timeAgo(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso).getTime();
  const diff = Date.now() - d;
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const days = Math.floor(h / 24);
  return `${days}d ago`;
}

export function nextDays(count: number) {
  const out: { iso: string; day: string; date: string; weekday: string }[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    out.push({
      iso: d.toISOString().slice(0, 10),
      weekday: i === 0 ? "Today" : d.toLocaleDateString("en-GB", { weekday: "short" }),
      day: String(d.getDate()),
      date: d.toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
    });
  }
  return out;
}

export const TIME_SLOTS = ["08:00", "10:00", "12:00", "14:00", "16:00", "18:00"];

export function titleCase(s?: string) {
  if (!s) return "";
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export const JOB_STATUS: Record<string, StatusMeta> = {
  open: { label: "Open for bids", color: colors.brand, bg: colors.brandTint, icon: "megaphone" },
  accepted: { label: "Booked", color: colors.brand, bg: colors.brandTint, icon: "person" },
  en_route: { label: "En Route", color: colors.accent, bg: colors.accentTint, icon: "navigate" },
  loading: { label: "Loading", color: colors.accent, bg: colors.accentTint, icon: "cube" },
  delivered: { label: "Delivered", color: colors.success, bg: colors.successTint, icon: "checkmark-done" },
  completed: { label: "Completed", color: colors.success, bg: colors.successTint, icon: "checkmark-done-circle" },
  cancelled: { label: "Cancelled", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
};
export const jobStatusMeta = (s?: string): StatusMeta =>
  (s && JOB_STATUS[s]) || { label: titleCase(s) || "—", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "ellipse-outline" };

export const paymentMeta = (s?: string): StatusMeta => {
  const map: Record<string, StatusMeta> = {
    paid: { label: "Paid", color: colors.success, bg: colors.successTint, icon: "checkmark-circle" },
    deposit_paid: { label: "Deposit Paid", color: colors.success, bg: colors.successTint, icon: "card" },
    unpaid: { label: "Unpaid", color: colors.warning, bg: colors.warningTint, icon: "time" },
  };
  return map[s || "unpaid"] || map.unpaid;
};

export const bookingStatusMeta = (s?: string): StatusMeta => {
  const map: Record<string, StatusMeta> = {
    "Awaiting Payment": { label: "Awaiting Payment", color: colors.warning, bg: colors.warningTint, icon: "time" },
    Confirmed: { label: "Confirmed", color: colors.success, bg: colors.successTint, icon: "checkmark-circle" },
    Cancelled: { label: "Cancelled", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  };
  return map[s || ""] || { label: s || "—", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "ellipse-outline" };
};

export const driverStatusMeta = (s?: string): StatusMeta => {
  const map: Record<string, StatusMeta> = {
    verified: { label: "Verified", color: colors.success, bg: colors.successTint, icon: "shield-checkmark" },
    pending: { label: "Pending review", color: colors.warning, bg: colors.warningTint, icon: "time" },
    rejected: { label: "Rejected", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
    suspended: { label: "Suspended", color: colors.error, bg: colors.errorTint, icon: "pause-circle" },
  };
  return map[s || "pending"] || map.pending;
};
