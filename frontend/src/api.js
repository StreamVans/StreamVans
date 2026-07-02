import axios from "axios";

const BASE = process.env.REACT_APP_BACKEND_URL;
const API = `${BASE}/api`;

const http = axios.create({ baseURL: API });

// ---- public ----
export const fetchQuote = (category, packageId, fields) =>
  http.post("/quote", { category, packageId, fields }).then((r) => r.data);

export const fetchAvailability = (date) =>
  http.get("/availability", { params: { date } }).then((r) => r.data);

export const checkAvailability = (params) =>
  http.get("/availability/check", { params }).then((r) => r.data);

export const requestQuote = (payload) =>
  http.post("/quote-request", payload).then((r) => r.data);

export const createBooking = (payload) =>
  http.post("/bookings", payload).then((r) => r.data);

export const notifyBookingStarted = (payload) =>
  http.post("/bookings/started", payload).then((r) => r.data).catch(() => null);

export const getBooking = (id) => http.get(`/bookings/${id}`).then((r) => r.data);

// ---- payments ----
export const createCheckout = (bookingId, amount = null, paymentType = "full") =>
  http
    .post("/payments/checkout/session", {
      bookingId,
      origin_url: window.location.origin,
      amount,
      paymentType,
    })
    .then((r) => r.data);

export const getCheckoutStatus = (sessionId) =>
  http.get(`/payments/checkout/status/${sessionId}`).then((r) => r.data);

// ---- staff (auth) ----
export const staffLogin = (email, password) =>
  http.post("/auth/staff/login", { email, password }).then((r) => r.data);

const authCfg = (token) => ({ headers: { Authorization: `Bearer ${token}` } });

export const listBookings = (token) =>
  http.get("/bookings", authCfg(token)).then((r) => r.data);

export const updateBookingStatus = (token, id, status) =>
  http.patch(`/bookings/${id}/status`, { status }, authCfg(token)).then((r) => r.data);

export const resendConfirmation = (token, id) =>
  http.post(`/bookings/${id}/resend-confirmation`, {}, authCfg(token)).then((r) => r.data);

export const listBlocks = () => http.get("/blocks").then((r) => r.data);

export const createBlock = (token, payload) =>
  http.post("/blocks", payload, authCfg(token)).then((r) => r.data);

export const deleteBlock = (token, id) =>
  http.delete(`/blocks/${id}`, authCfg(token)).then((r) => r.data);

// ---- marketplace: drivers ----
export const driverRegister = (payload) => http.post("/drivers/register", payload).then((r) => r.data);
export const driverLogin = (email, password) => http.post("/drivers/login", { email, password }).then((r) => r.data);
export const driverMe = (token) => http.get("/drivers/me", authCfg(token)).then((r) => r.data);
export const driverConnectStatus = (token) => http.get("/drivers/connect/status", authCfg(token)).then((r) => r.data);
export const driverConnectOnboard = (token, originUrl) =>
  http.post("/drivers/connect/onboard", { origin_url: originUrl }, authCfg(token)).then((r) => r.data);
export const driverConnectLoginLink = (token) =>
  http.post("/drivers/connect/login-link", {}, authCfg(token)).then((r) => r.data);
export const uploadDriverDoc = (token, docType, file) => {
  const fd = new FormData();
  fd.append("docType", docType);
  fd.append("file", file);
  return http.post("/uploads/driver-doc", fd, authCfg(token)).then((r) => r.data);
};
export const fetchAvailableJobs = (token) => http.get("/jobs/available", authCfg(token)).then((r) => r.data);
export const submitBid = (token, jobId, payload) =>
  http.post(`/jobs/${jobId}/bids`, payload, authCfg(token)).then((r) => r.data);
export const fetchMyBids = (token) => http.get("/drivers/my-bids", authCfg(token)).then((r) => r.data);
export const fetchMyJobs = (token) => http.get("/drivers/my-jobs", authCfg(token)).then((r) => r.data);
export const driverUpdateJobStatus = (token, jobId, status) =>
  http.patch(`/jobs/${jobId}/driver-status`, { status }, authCfg(token)).then((r) => r.data);

// ---- marketplace: jobs (public) ----
export const manageJob = (jobId, token) =>
  http.get(`/jobs/${jobId}/manage`, { params: { token } }).then((r) => r.data);
export const acceptBid = (jobId, token, bidId) =>
  http.post(`/jobs/${jobId}/accept-bid`, { token, bidId, origin_url: window.location.origin }).then((r) => r.data);
export const confirmJobComplete = (jobId, token) =>
  http.post(`/jobs/${jobId}/confirm-complete`, null, { params: { token } }).then((r) => r.data);
export const reviewJob = (jobId, token, rating, review) =>
  http.post(`/jobs/${jobId}/review`, { token, rating, review }).then((r) => r.data);
export const cancelJob = (jobId, token) =>
  http.post(`/jobs/${jobId}/cancel`, null, { params: { token } }).then((r) => r.data);
export const withdrawBid = (token, jobId) =>
  http.delete(`/jobs/${jobId}/bids/me`, authCfg(token)).then((r) => r.data);
export const updateJobLocation = (token, jobId, lat, lng) =>
  http.post(`/jobs/${jobId}/location`, { lat, lng }, authCfg(token)).then((r) => r.data);
export const raiseDispute = (jobId, token, reason) =>
  http.post(`/jobs/${jobId}/dispute`, { token, reason }).then((r) => r.data);
export const raiseDriverDispute = (token, jobId, reason) =>
  http.post(`/jobs/${jobId}/driver-dispute`, { reason }, authCfg(token)).then((r) => r.data);

// ---- customer dashboard (magic link) ----
export const requestCustomerAccess = (email) =>
  http.post("/customer/request-access", { email, origin_url: window.location.origin }).then((r) => r.data);
export const customerDashboard = (token) =>
  http.get("/customer/dashboard", { params: { token } }).then((r) => r.data);

// ---- marketplace: jobs (public) ----
export const uploadJobPhoto = (file) => {
  const fd = new FormData();
  fd.append("file", file);
  return http.post("/uploads/job-photo", fd).then((r) => r.data);
};
export const postJob = (payload) =>
  http.post("/jobs", { ...payload, originUrl: window.location.origin }).then((r) => r.data);

// ---- marketplace: admin ----
export const adminListDrivers = (token) => http.get("/admin/drivers", authCfg(token)).then((r) => r.data);
export const adminSetDriverStatus = (token, id, status, note = "") =>
  http.patch(`/admin/drivers/${id}/status`, { status, note }, authCfg(token)).then((r) => r.data);
export const adminListJobs = (token) => http.get("/admin/jobs", authCfg(token)).then((r) => r.data);
export const adminJobBids = (token, jobId) => http.get(`/admin/jobs/${jobId}/bids`, authCfg(token)).then((r) => r.data);
export const adminCompleteJob = (token, jobId) => http.post(`/admin/jobs/${jobId}/complete`, {}, authCfg(token)).then((r) => r.data);
export const adminAssignJob = (token, jobId, driverId) => http.post(`/admin/jobs/${jobId}/assign`, { driverId }, authCfg(token)).then((r) => r.data);
export const adminDeleteJob = (token, jobId) => http.delete(`/admin/jobs/${jobId}`, authCfg(token)).then((r) => r.data);
export const adminPayouts = (token) => http.get("/admin/payouts", authCfg(token)).then((r) => r.data);
export const adminMarkPayout = (token, jobId) =>
  http.patch(`/admin/jobs/${jobId}/payout`, {}, authCfg(token)).then((r) => r.data);
export const adminRefunds = (token) => http.get("/admin/refunds", authCfg(token)).then((r) => r.data);
export const adminMarkRefund = (token, jobId) =>
  http.patch(`/admin/jobs/${jobId}/refund`, {}, authCfg(token)).then((r) => r.data);
export const adminDisputes = (token) => http.get("/admin/disputes", authCfg(token)).then((r) => r.data);
export const adminResolveDispute = (token, jobId, resolution) =>
  http.patch(`/admin/jobs/${jobId}/dispute`, { resolution }, authCfg(token)).then((r) => r.data);
export const adminSetFeatured = (token, driverId, featured) =>
  http.patch(`/admin/drivers/${driverId}/featured`, { featured }, authCfg(token)).then((r) => r.data);
export const adminReporting = (token) => http.get("/admin/reporting", authCfg(token)).then((r) => r.data);

export const adminAvailability = (token, date) =>
  http.get("/admin/availability", { params: { date }, ...authCfg(token) }).then((r) => r.data);

export const calendarStatus = (token) => http.get("/calendar/status", authCfg(token)).then((r) => r.data);
export const calendarLogin = (token, originUrl) =>
  http.get("/calendar/login", { params: { origin_url: originUrl }, ...authCfg(token) }).then((r) => r.data);
export const calendarDisconnect = (token) => http.post("/calendar/disconnect", {}, authCfg(token)).then((r) => r.data);

export const fileUrl = (fileId, token) => `${API}/files/${fileId}?token=${encodeURIComponent(token)}`;
