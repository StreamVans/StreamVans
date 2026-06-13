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
