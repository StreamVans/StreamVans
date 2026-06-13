// Shared constants + tiny driver-session helper for the StreamVans Job Marketplace.

export const DRIVER_DOCS = [
  "Driving Licence",
  "Proof of Address",
  "Vehicle Insurance",
  "Goods-in-Transit Insurance",
  "Public Liability Insurance",
  "MOT Certificate",
  "V5 / Logbook",
  "Right to Work",
];

export const JOB_TYPES = [
  "House removals",
  "Single item delivery",
  "Multi-drop logistics",
  "Office removals",
  "Student moves",
  "Vehicle transportation",
  "Van and driver jobs",
  "Long-distance transport",
];

export const VEHICLE_TYPES = [
  "Small Van", "SWB Transit", "LWB Transit", "Luton Van", "7.5t Lorry",
  "Car Transporter", "Pickup / 4x4", "Other",
];

const KEY = "sv_driver_session";

export const saveDriverSession = (data) => localStorage.setItem(KEY, JSON.stringify(data));
export const getDriverSession = () => {
  try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; }
};
export const clearDriverSession = () => localStorage.removeItem(KEY);

export const PRIVACY_NOTICE =
  "StreamVans connects customers with verified drivers and transport partners. Driver details and customer details are protected until a booking deposit is paid through the StreamVans platform. This protects both parties and helps ensure that jobs are properly confirmed, recorded and managed.";

export const BADGE_STYLES = {
  Bronze: "bg-amber-100 text-amber-800 border-amber-200",
  Silver: "bg-slate-100 text-slate-700 border-slate-300",
  Gold: "bg-yellow-100 text-yellow-800 border-yellow-300",
  Platinum: "bg-indigo-100 text-indigo-800 border-indigo-200",
};

export const JOB_STATUS = {
  open: { label: "Open for bids", cls: "bg-sky text-brand" },
  accepted: { label: "Driver booked", cls: "bg-blue-100 text-blue-700" },
  en_route: { label: "Driver en route", cls: "bg-indigo-100 text-indigo-700" },
  loading: { label: "Loading", cls: "bg-amber-100 text-amber-700" },
  delivered: { label: "Delivered", cls: "bg-violet-100 text-violet-700" },
  completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-700" },
};

export const NEXT_DRIVER_STATUS = { accepted: "en_route", en_route: "loading", loading: "delivered" };
export const DRIVER_STATUS_LABEL = { en_route: "Start journey (En route)", loading: "Mark Loading", delivered: "Mark Delivered" };
