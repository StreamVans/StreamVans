import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
const SESSION_KEY = "sv_session_v2";

// Public site origin — used to build Stripe success/cancel redirect targets and
// Stripe Connect onboarding return URLs. On mobile we poll status, so the actual
// redirect page just needs to be a real page (the live website).
export const SITE_ORIGIN = "https://www.streamvans.com";

export type Role = "customer" | "driver" | "staff" | "depot";
export type Session = { role: Role; token: string; profile: any };

export async function saveSession(s: Session) {
  await storage.secureSet(SESSION_KEY, s as any);
}
export async function loadSession(): Promise<Session | null> {
  return (await storage.secureGet<any>(SESSION_KEY, null)) as Session | null;
}
export async function clearSession() {
  await storage.secureRemove(SESSION_KEY);
}
export async function getToken(): Promise<string | null> {
  const s = await loadSession();
  return s?.token ?? null;
}

type Opts = { method?: string; body?: any; auth?: boolean; query?: Record<string, any> };

export async function api(path: string, opts: Opts = {}) {
  const { method = "GET", body, auth = true, query } = opts;
  const token = auth ? await getToken() : null;
  let url = `${BASE}/api${path}`;
  if (query) {
    const qs = Object.entries(query)
      .filter(([, v]) => v !== undefined && v !== null && v !== "")
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
      .join("&");
    if (qs) url += `?${qs}`;
  }
  const res = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg = (data && (data.detail || data.message)) || `Request failed (${res.status})`;
    const err: any = new Error(typeof msg === "string" ? msg : "Request failed");
    err.status = res.status;
    throw err;
  }
  return data;
}

export const roleHome = (role?: Role): any =>
  role === "driver" ? "/(driver)" : role === "staff" ? "/(admin)" : role === "depot" ? "/(depot)" : "/(customer)";

export const fileUrl = (fileId: string, token: string) =>
  `${BASE}/api/files/${fileId}?token=${encodeURIComponent(token)}`;

/* ------------------------------- public ------------------------------- */
export const getConfig = () => api("/config", { auth: false });
export const getContent = () => api("/content", { auth: false });
export const getQuote = (category: string, packageId: string, fields: any) =>
  api("/quote", { method: "POST", auth: false, body: { category, packageId, fields } });
export const checkAvailability = (params: { category: string; resource: string; date: string; slot: string }) =>
  api("/availability/check", { auth: false, query: params });
export const requestQuote = (payload: any) => api("/quote-request", { method: "POST", auth: false, body: payload });

/* -------------------------------- auth -------------------------------- */
export const staffLoginApi = (email: string, password: string) =>
  api("/auth/staff/login", { method: "POST", auth: false, body: { email, password } });
export const depotLoginApi = (email: string, password: string) =>
  api("/depot/login", { method: "POST", auth: false, body: { email, password } });
export const driverLoginApi = (email: string, password: string) =>
  api("/drivers/login", { method: "POST", auth: false, body: { email, password } });
export const driverRegisterApi = (payload: any) =>
  api("/drivers/register", { method: "POST", auth: false, body: payload });
export const customerLoginApi = (email: string, password: string) =>
  api("/customers/login", { method: "POST", auth: false, body: { email, password } });
export const customerRegisterApi = (payload: any) =>
  api("/customers/register", { method: "POST", auth: false, body: payload });

/* ------------------------------ customer ------------------------------ */
export const customerMe = () => api("/customers/me");
export const myOrders = () => api("/customers/my-orders");
export const createBooking = (payload: any) => api("/bookings", { method: "POST", auth: false, body: payload });
export const getBooking = (id: string) => api(`/bookings/${id}`, { auth: false });
export const postJob = (payload: any) =>
  api("/jobs", { method: "POST", auth: false, body: { ...payload, originUrl: SITE_ORIGIN } });
export const uploadJobPhotoBase64 = (dataUrl: string, filename = "photo.jpg") =>
  api("/uploads/job-photo-base64", { method: "POST", auth: false, body: { dataUrl, filename } });
export const manageJob = (jobId: string, token: string) =>
  api(`/jobs/${jobId}/manage`, { auth: false, query: { token } });
export const acceptBid = (jobId: string, token: string, bidId: string) =>
  api(`/jobs/${jobId}/accept-bid`, { method: "POST", auth: false, body: { token, bidId, origin_url: SITE_ORIGIN } });
export const confirmJobComplete = (jobId: string, token: string) =>
  api(`/jobs/${jobId}/confirm-complete`, { method: "POST", auth: false, query: { token } });
export const reviewJob = (jobId: string, token: string, rating: number, review: string) =>
  api(`/jobs/${jobId}/review`, { method: "POST", auth: false, body: { token, rating, review } });
export const cancelJob = (jobId: string, token: string) =>
  api(`/jobs/${jobId}/cancel`, { method: "POST", auth: false, query: { token } });
export const raiseDispute = (jobId: string, token: string, reason: string) =>
  api(`/jobs/${jobId}/dispute`, { method: "POST", auth: false, body: { token, reason } });

/* ------------------------------ payments ------------------------------ */
export const createCheckout = (bookingId: string, amount: number | null = null, paymentType = "full") =>
  api("/payments/checkout/session", {
    method: "POST",
    auth: false,
    body: { bookingId, origin_url: SITE_ORIGIN, amount, paymentType },
  });
export const checkoutStatus = (sessionId: string) => api(`/payments/checkout/status/${sessionId}`, { auth: false });

/* ------------------------------- driver ------------------------------- */
export const driverMe = () => api("/drivers/me");
export const availableJobs = () => api("/jobs/available");
export const submitBid = (jobId: string, payload: { amount: number; message?: string; etaText?: string }) =>
  api(`/jobs/${jobId}/bids`, { method: "POST", body: payload });
export const withdrawBid = (jobId: string) => api(`/jobs/${jobId}/bids/me`, { method: "DELETE" });
export const myBids = () => api("/drivers/my-bids");
export const driverMyJobs = () => api("/drivers/my-jobs");
export const driverUpdateJobStatus = (jobId: string, status: string) =>
  api(`/jobs/${jobId}/driver-status`, { method: "PATCH", body: { status } });
export const driverDispute = (jobId: string, reason: string) =>
  api(`/jobs/${jobId}/driver-dispute`, { method: "POST", body: { reason } });
export const uploadDriverDocBase64 = (docType: string, dataUrl: string, filename = "doc.jpg", expiresAt = "") =>
  api("/uploads/driver-doc-base64", { method: "POST", body: { docType, dataUrl, filename, expiresAt } });
export const connectStatus = () => api("/drivers/connect/status");
export const connectOnboard = () => api("/drivers/connect/onboard", { method: "POST", body: { origin_url: SITE_ORIGIN } });
export const connectLoginLink = () => api("/drivers/connect/login-link", { method: "POST" });

/* -------------------------------- admin ------------------------------- */
export const adminReporting = (period: "week" | "month" | "all" = "all") => api("/admin/reporting", { query: { period } });
export const adminListDrivers = () => api("/admin/drivers");
export const adminDriverDetail = (id: string) => api(`/admin/drivers/${id}`);
export const adminSetDriverStatus = (id: string, status: string, note = "", override = false) =>
  api(`/admin/drivers/${id}/status`, { method: "PATCH", body: { status, note, override } });
export const adminReviewDocument = (driverId: string, fileId: string, body: { status: "under_review" | "approved" | "rejected"; reason?: string; expiresAt?: string }) =>
  api(`/admin/drivers/${driverId}/documents/${fileId}`, { method: "PATCH", body });
export const adminSetFeatured = (id: string, featured: boolean) =>
  api(`/admin/drivers/${id}/featured`, { method: "PATCH", body: { featured } });
export const adminListJobs = (includeArchived = false) => api("/admin/jobs", { query: { includeArchived: includeArchived ? "true" : "" } });
export const adminJobDetail = (jobId: string) => api(`/admin/jobs/${jobId}`);
export const adminJobBids = (jobId: string) => api(`/admin/jobs/${jobId}/bids`);
export const adminArchiveJob = (jobId: string, reason: string) => api(`/admin/jobs/${jobId}/archive`, { method: "POST", body: { reason } });
export const adminCancelJob = (jobId: string, reason: string) => api(`/admin/jobs/${jobId}/cancel`, { method: "POST", body: { reason } });
export const adminApprovePayout = (jobId: string, note = "", overrideHold = false) =>
  api(`/admin/jobs/${jobId}/payout/approve`, { method: "POST", body: { note, overrideHold } });
export const adminAssignJob = (jobId: string, driverId: string) =>
  api(`/admin/jobs/${jobId}/assign`, { method: "POST", body: { driverId } });
export const adminCompleteJob = (jobId: string) => api(`/admin/jobs/${jobId}/complete`, { method: "POST" });
export const adminDeleteJob = (jobId: string) => api(`/admin/jobs/${jobId}`, { method: "DELETE" });
export const adminPayouts = () => api("/admin/payouts");
export const adminMarkPayout = (jobId: string) => api(`/admin/jobs/${jobId}/payout`, { method: "PATCH" });
export const adminRefunds = () => api("/admin/refunds");
export const adminMarkRefund = (jobId: string) => api(`/admin/jobs/${jobId}/refund`, { method: "PATCH" });
export const adminDisputes = () => api("/admin/disputes");
export const adminResolveDispute = (jobId: string, resolution: string) =>
  api(`/admin/jobs/${jobId}/dispute`, { method: "PATCH", body: { resolution } });
export const adminListBookings = () => api("/bookings");
export const adminUpdateBookingStatus = (id: string, status: string) =>
  api(`/bookings/${id}/status`, { method: "PATCH", body: { status } });
export const adminStripeStatus = () => api("/admin/stripe-status");
export const adminWebsiteSync = () => api("/admin/website-sync");
export const adminWebsiteSyncRun = () => api("/admin/website-sync/run", { method: "POST" });
export const adminAlerts = () => api("/admin/alerts");
export const adminAlertRead = (id: string) => api(`/admin/alerts/${id}/read`, { method: "POST" });
export const adminAlertSettings = () => api("/admin/alert-settings");
export const adminAlertSettingsSave = (body: { phone: string; channel: string; smsEnabled: boolean; pushEnabled: boolean }) => api("/admin/alert-settings", { method: "PUT", body });
export const adminAlertSettingsTest = () => api("/admin/alert-settings/test", { method: "POST" });
export const adminReactivationCheck = (jobId: string) => api(`/admin/jobs/${jobId}/reactivation-check`);
export const adminReactivateJob = (jobId: string, body: { date: string; note?: string; customerAuthorised: boolean }) => api(`/admin/jobs/${jobId}/reactivate`, { method: "POST", body });
export const adminShifts = (date?: string) => api("/admin/shifts", { query: { date } });
export const driverShift = () => api("/drivers/shift");
export const driverCheckIn = () => api("/drivers/shift/check-in", { method: "POST" });
export const driverCheckOut = () => api("/drivers/shift/check-out", { method: "POST" });
export const adminMessages = (q: { status?: string; channel?: string; kind?: string; q?: string } = {}) => api("/admin/messages", { query: q });
export const adminMessageTest = (to: string, body: string, channel: string) => api("/admin/messages/test", { method: "POST", body: { to, body, channel } });
export const adminMessageResend = (id: string) => api(`/admin/messages/${id}/resend`, { method: "POST" });

/* --------------------------- account deletion --------------------------- */
export const deleteCustomerAccount = () => api("/customers/me", { method: "DELETE" });
export const deleteDriverAccount = () => api("/drivers/me", { method: "DELETE" });

/* ----------------------------- live tracking ---------------------------- */
export const sendDriverLocation = (jobId: string, lat: number, lng: number) =>
  api(`/jobs/${jobId}/location`, { method: "POST", body: { lat, lng } });

/* -------------------------------- chat ---------------------------------- */
export const getJobChat = (jobId: string, token?: string) =>
  api(`/jobs/${jobId}/chat`, { query: token ? { token } : undefined });
export const sendJobChat = (jobId: string, text: string, token?: string) =>
  api(`/jobs/${jobId}/chat`, { method: "POST", body: { text, token } });

/* ----------------------------- notifications ---------------------------- */
export const getNotifications = () => api("/notifications");
export const markNotificationsRead = () => api("/notifications/read", { method: "POST" });

/* ------------------------- driver availability -------------------------- */
export const setDriverAvailability = (online: boolean) =>
  api("/drivers/availability", { method: "PATCH", body: { online } });

/* --------------------------- saved addresses ---------------------------- */
export const getSavedAddresses = () => api("/customers/addresses");
export const addSavedAddress = (label: string, address: string) =>
  api("/customers/addresses", { method: "POST", body: { label, address } });
export const deleteSavedAddress = (id: string) =>
  api(`/customers/addresses/${id}`, { method: "DELETE" });

/* ----------------------------- driver stats ------------------------------ */
export const driverStats = () => api("/drivers/stats");

/* --------------------------- recurring bookings -------------------------- */
export const repeatBooking = (id: string, frequency: string, count: number) =>
  api(`/bookings/${id}/repeat`, { method: "POST", body: { frequency, count } });
