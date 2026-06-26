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
  pending: { label: "Pending", color: colors.warning, bg: colors.warningTint, icon: "time" },
  rejected: { label: "Rejected", color: colors.error, bg: colors.errorTint, icon: "close-circle" },
  expired: { label: "Expired", color: colors.error, bg: colors.errorTint, icon: "alert-circle" },
  missing: { label: "Not uploaded", color: colors.textMuted, bg: colors.surfaceSubtle, icon: "cloud-upload-outline" },
};

export const docStatusMeta = (s?: string | null): StatusMeta => DOC_STATUS[s || "missing"] || DOC_STATUS.missing;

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
