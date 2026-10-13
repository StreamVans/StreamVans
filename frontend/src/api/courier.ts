import { api } from "@/src/api/client";

/* ------------------------------ admin / depot ------------------------------ */
export const courierMeta = () => api("/courier/meta");
export const courierDashboard = (date?: string) => api("/courier/dashboard", { query: { date } });
export const courierPartners = () => api("/courier/partners");
export const courierCreatePartner = (name: string, code = "") => api("/courier/partners", { method: "POST", body: { name, code } });
export const courierBatches = (q: { date?: string; partnerId?: string } = {}) => api("/courier/batches", { query: q });
export const courierCreateBatch = (body: { partnerId?: string; partnerName?: string; deliveryDate: string; reference?: string; notes?: string }) =>
  api("/courier/batches", { method: "POST", body });
export const courierBatch = (id: string) => api(`/courier/batches/${id}`);
export const courierBatchStage = (id: string, stage: string) => api(`/courier/batches/${id}/stage`, { method: "POST", body: { stage } });
export const courierAddParcel = (batchId: string, body: { barcode: string; recipient?: string; address?: string; postcode?: string; phone?: string; notes?: string }) =>
  api(`/courier/batches/${batchId}/parcels`, { method: "POST", body });
export const courierImportCsv = (batchId: string, csvText: string) => api(`/courier/batches/${batchId}/parcels/import`, { method: "POST", body: { csvText } });
export const courierBatchParcels = (batchId: string, q: { status?: string; q?: string } = {}) => api(`/courier/batches/${batchId}/parcels`, { query: q });
export const courierScan = (batchId: string, barcode: string, mode: string) => api(`/courier/batches/${batchId}/parcels/scan`, { method: "POST", body: { barcode, mode } });
export const courierBuildRoutes = (batchId: string, maxParcelsPerRound = 40) => api(`/courier/batches/${batchId}/build-routes`, { method: "POST", body: { maxParcelsPerRound } });
export const courierRounds = (q: { date?: string; batchId?: string; stage?: string } = {}) => api("/courier/rounds", { query: q });
export const courierCreateRound = (body: { batchId: string; areaCode?: string; zoneName?: string; partnerRouteId?: string }) => api("/courier/rounds", { method: "POST", body });
export const courierRound = (id: string) => api(`/courier/rounds/${id}`);
export const courierPatchRound = (id: string, body: Record<string, any>) => api(`/courier/rounds/${id}`, { method: "PATCH", body });
export const courierRoundAddParcels = (id: string, barcodes: string[]) => api(`/courier/rounds/${id}/parcels`, { method: "POST", body: { barcodes } });
export const courierRoundRemoveParcels = (id: string, parcelIds: string[]) => api(`/courier/rounds/${id}/parcels/remove`, { method: "POST", body: { parcelIds } });
export const courierRoundStage = (id: string, stage: string) => api(`/courier/rounds/${id}/stage`, { method: "POST", body: { stage } });
export const courierDrivers = () => api("/courier/drivers");
export const courierSearch = (q: string) => api("/courier/parcels/search", { query: { q } });
export const courierFeed = (limit = 40) => api("/courier/feed", { query: { limit } });
export const courierExceptions = () => api("/courier/exceptions");
export const courierReturns = () => api("/courier/returns");
export const courierParcel = (id: string) => api(`/courier/parcels/${id}`);
export const courierPatchParcel = (id: string, body: Record<string, any>) => api(`/courier/parcels/${id}`, { method: "PATCH", body });
export const courierParcelStatus = (id: string, status: string, note = "") => api(`/courier/parcels/${id}/status`, { method: "POST", body: { status, note } });
export const courierReattempt = (id: string) => api(`/courier/parcels/${id}/reattempt`, { method: "POST" });
export const courierTrackingLink = (id: string) => api(`/courier/parcels/${id}/tracking-link`);
export const courierRoundEvents = (id: string) => api(`/courier/rounds/${id}/events`);
export const courierDispatch = (date?: string) => api("/courier/dispatch", { query: { date } });
export const courierIncidents = () => api("/courier/incidents");
export const courierRecordIncident = (parcelId: string, body: { type: string; note?: string; photo?: string | null }) => api(`/courier/parcels/${parcelId}/incident`, { method: "POST", body });
export const courierResolveIncident = (id: string, note: string) => api(`/courier/incidents/${id}/resolve`, { method: "POST", body: { status: "resolved", note } });

/* ------------------------------ courier settings ------------------------------ */
export const courierSettings = () => api("/courier/settings");
export const courierSavePartner = (body: Record<string, any>, id?: string) => api(id ? `/courier/partners/${id}` : "/courier/partners", { method: id ? "PATCH" : "POST", body });
export const courierDeletePartner = (id: string) => api(`/courier/partners/${id}`, { method: "DELETE" });
export const courierSaveDepot = (body: { name: string; address?: string; postcode?: string }, id?: string) => api(id ? `/courier/depots/${id}` : "/courier/depots", { method: id ? "PATCH" : "POST", body });
export const courierDeleteDepot = (id: string) => api(`/courier/depots/${id}`, { method: "DELETE" });
export const courierSaveArea = (body: { name: string; postcodes: string[]; depotId?: string }, id?: string) => api(id ? `/courier/areas/${id}` : "/courier/areas", { method: id ? "PATCH" : "POST", body });
export const courierDeleteArea = (id: string) => api(`/courier/areas/${id}`, { method: "DELETE" });

/* --------------------------------- driver --------------------------------- */
export const driverRoutes = (date?: string) => api("/courier/driver/routes", { query: { date } });
export const driverRound = (id: string) => api(`/courier/driver/rounds/${id}`);
export const driverStartRound = (id: string) => api(`/courier/driver/rounds/${id}/start`, { method: "POST" });
export const driverCompleteRound = (id: string) => api(`/courier/driver/rounds/${id}/complete`, { method: "POST" });
export const driverRoundScan = (id: string, barcode: string) => api(`/courier/driver/rounds/${id}/scan`, { method: "POST", body: { barcode } });
export const driverScanLookup = (barcode: string) => api("/courier/driver/scan-lookup", { query: { barcode } });
export const driverDeliver = (parcelId: string, body: { podType: string; signedBy?: string; note?: string; lat?: number | null; lng?: number | null; photos?: string[]; signaturePaths?: string[]; barcodeVerified?: boolean }) =>
  api(`/courier/driver/parcels/${parcelId}/deliver`, { method: "POST", body });
export const driverFail = (parcelId: string, body: { reason: string; note?: string; lat?: number | null; lng?: number | null; photo?: string | null }) =>
  api(`/courier/driver/parcels/${parcelId}/fail`, { method: "POST", body });

/* --------------------------------- public --------------------------------- */
export const trackParcel = (token: string) => api(`/courier/track/${encodeURIComponent(token.trim())}`, { auth: false });
export const driverReviews = (driverId: string) => api(`/drivers/${driverId}/reviews`, { auth: false });
