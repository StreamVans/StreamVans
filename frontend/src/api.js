import axios from "axios";

const BASE = process.env.REACT_APP_BACKEND_URL;
const API = `${BASE}/api`;

const http = axios.create({ baseURL: API });

// ---- public ----
export const fetchQuote = (category, packageId, fields) =>
  http.post("/quote", { category, packageId, fields }).then((r) => r.data);

export const fetchAvailability = (date) =>
  http.get("/availability", { params: { date } }).then((r) => r.data);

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
