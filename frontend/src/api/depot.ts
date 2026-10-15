import { api } from "@/src/api/client";

export type ReceiveException = { type: string; note?: string; photo?: string | null };

/* ------------------------- parcel receiving staff ------------------------- */
export const depotMe = () => api("/depot/me");
export const depotHome = () => api("/depot/home");
export const depotLookup = (barcode: string) => api("/depot/lookup", { query: { barcode } });
export const depotReceive = (barcode: string, clientRef?: string, exception?: ReceiveException | null) =>
  api("/depot/receive", { method: "POST", body: { barcode, clientRef, exception: exception || null } });
export const depotReceiveSync = (scans: { barcode: string; clientRef: string; exception?: ReceiveException | null; action?: "receive" | "sort" }[]) =>
  api("/depot/receive/sync", { method: "POST", body: { scans } });
export const depotReportException = (type: string, note: string, barcode = "", photo: string | null = null) =>
  api("/depot/exceptions", { method: "POST", body: { type, note, barcode, photo } });
export const depotReceived = (date?: string) => api("/depot/received", { query: { date } });
export const depotSort = (barcode: string, clientRef?: string) =>
  api("/depot/sort", { method: "POST", body: { barcode, clientRef, action: "sort" } });
export const depotBays = () => api("/depot/bays");
export const depotExpected = () => api("/depot/expected");

/* --------------------------- admin management ---------------------------- */
export const adminDepotStaff = () => api("/admin/depot-staff");
export const adminCreateDepotStaff = (body: { name: string; email: string; password: string; depotId: string }) =>
  api("/admin/depot-staff", { method: "POST", body });
export const adminPatchDepotStaff = (id: string, body: { name?: string; depotId?: string; status?: string; password?: string }) =>
  api(`/admin/depot-staff/${id}`, { method: "PATCH", body });
export const adminReceivingLog = (date?: string, depotId?: string) => api("/admin/receiving", { query: { date, depotId } });
export const adminVoidReceipt = (id: string, reason: string) => api(`/admin/receiving/${id}/void`, { method: "POST", body: { reason } });
export const adminReceivingReport = (date?: string, depotId?: string) => api("/admin/receiving/report", { query: { date, depotId } });
