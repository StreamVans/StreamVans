// UK-focused format validators for customer-entered contact fields.

export const isValidEmail = (v) =>
  /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test((v || "").trim());

// UK phone: accepts +44 / 0044 / 0 prefix, 10-11 digits. Ignores spaces, dashes, brackets.
export const isValidUKPhone = (v) => {
  let d = (v || "").replace(/[\s()\-.]/g, "");
  if (d.startsWith("+44")) d = "0" + d.slice(3);
  else if (d.startsWith("0044")) d = "0" + d.slice(4);
  return /^0\d{9,10}$/.test(d);
};

// UK postcode (e.g. DD1 1AA, EH1 1AA, SW1A 1AA). Case-insensitive, optional space.
export const isValidUKPostcode = (v) =>
  /^[A-Za-z]{1,2}\d[A-Za-z\d]?\s*\d[A-Za-z]{2}$/.test((v || "").trim());

// Input sanitizers — strip characters that can't appear in each field type.
export const sanitizeEmail = (v) => (v || "").replace(/\s/g, "");
export const sanitizePhone = (v) => (v || "").replace(/[^\d+()\-\s]/g, "");
export const sanitizePostcode = (v) =>
  (v || "").replace(/[^A-Za-z0-9 ]/g, "").toUpperCase().slice(0, 8);
