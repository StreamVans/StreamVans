import { colors } from "@/src/theme/theme";

/** Parcel status → label/colour (same ids as the website). */
export const PARCEL_STATUS: Record<string, { label: string; color: string; bg: string; icon: string }> = {
  expected: { label: "Expected", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "time-outline" },
  received: { label: "Received", color: colors.brand, bg: colors.brandTint, icon: "download-outline" },
  sorted: { label: "Sorted", color: colors.brandBright, bg: colors.brandTint, icon: "git-branch-outline" },
  allocated: { label: "Allocated", color: colors.brandDark, bg: colors.surfaceSubtle, icon: "map-outline" },
  out_for_delivery: { label: "Out for delivery", color: colors.accent, bg: colors.accentTint, icon: "car-outline" },
  delivered: { label: "Delivered", color: colors.success, bg: colors.successTint, icon: "checkmark-circle" },
  failed: { label: "Attempted", color: colors.error, bg: colors.errorTint, icon: "alert-circle" },
  returned_to_depot: { label: "Back at depot", color: colors.warning, bg: colors.warningTint, icon: "return-down-back" },
  returned_to_partner: { label: "Returned to partner", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "arrow-undo" },
  damaged: { label: "Damaged", color: colors.error, bg: colors.errorTint, icon: "warning" },
  missing: { label: "Missing", color: colors.error, bg: colors.errorTint, icon: "help-circle" },
};

export const ROUND_STAGE: Record<string, { label: string; color: string; bg: string }> = {
  awaiting_driver: { label: "Awaiting driver", color: colors.textSecondary, bg: colors.surfaceSubtle },
  driver_accepted: { label: "Assigned", color: colors.brand, bg: colors.brandTint },
  dispatched: { label: "In progress", color: colors.accent, bg: colors.accentTint },
  completed: { label: "Completed", color: colors.success, bg: colors.successTint },
  returns_pending: { label: "Returns pending", color: colors.warning, bg: colors.warningTint },
};

export const SCAN_RESULT: Record<string, { label: string; color: string; icon: string }> = {
  received: { label: "Received", color: colors.success, icon: "checkmark-circle" },
  sorted: { label: "Sorted", color: colors.success, icon: "git-branch" },
  loaded: { label: "Loaded", color: colors.success, icon: "cube" },
  returned: { label: "Back at depot", color: colors.brand, icon: "return-down-back" },
  duplicate: { label: "Already scanned", color: colors.warning, icon: "copy" },
  unexpected: { label: "Not on manifest — added", color: colors.accent, icon: "add-circle" },
  error: { label: "Rejected", color: colors.error, icon: "close-circle" },
};

export const statusMeta = (s?: string) => PARCEL_STATUS[s || ""] || { label: s || "—", color: colors.textSecondary, bg: colors.surfaceSubtle, icon: "ellipse" };

export const fmtTime = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
export const fmtDate = (d?: string | null) =>
  d ? new Date(d.length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) : "";
export const fmtDateTime = (iso?: string | null) => (iso ? `${fmtDate(iso)} · ${fmtTime(iso)}` : "");
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const mapsUrl = (address?: string, postcode?: string) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(`${address || ""} ${postcode || ""}`.trim())}`;
