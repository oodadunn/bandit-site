export const VENDOR_APPLY_PATH = "/vendors/apply";
export const VENDOR_APPLY_URL = "https://www.banditwire.com/vendors/apply";
export const VENDOR_PORTAL_PATH = "/vendor";
export const VENDOR_PORTAL_LOGIN_PATH = "/vendor/login";
export const VENDOR_PORTAL_URL = "https://www.banditwire.com/vendor";
export const W9_MAX_BYTES = 10 * 1024 * 1024;

export const VENDOR_PRODUCT_LINES = [
  "Single-Loop Bale Ties",
  "Auto-Tie Box Wire",
  "Stand / Stump Wire",
  "Double-Loop Ties",
  "Baler Sales / Leasing",
  "Compactor Sales / Leasing",
  "Equipment Repair & Service",
  "Other",
] as const;

export const VENDOR_DEFAULT_PAYMENT_TERMS = "Net 45";
export const VENDOR_STANDARD_PAYMENT_TERMS = ["Net 45", "Net 30"] as const;
export const VENDOR_OTHER_PAYMENT_TERMS = "Other (requires approval)";
export const VENDOR_PAYMENT_TERMS = ["Net 45", "Net 30", "Other (requires approval)"] as const;

export const VENDOR_REMITTANCE_METHODS = ["ACH", "Check"] as const;
export const VENDOR_LEGACY_ACH_REMITTANCE = "ACH via Mercury";
export const VENDOR_REMITTANCE_METHOD_LABELS: Record<(typeof VENDOR_REMITTANCE_METHODS)[number], string> = {
  ACH: "ACH (Direct Deposit)",
  Check: "Check",
};

export const VENDOR_BANKING_FOLLOW_UP_NOTICE =
  "Once you submit this packet, our banking partner will send one secure follow-up email to your AR address to collect your W-9 and payment details (ACH routing/account info or check mailing address).";

export function vendorApplyUrl(token?: string | null): string {
  if (!token) return VENDOR_APPLY_URL;
  return `${VENDOR_APPLY_URL}?token=${encodeURIComponent(token)}`;
}

export function isAchRemittanceMethod(value: string | null | undefined): boolean {
  return value === "ACH" || value === VENDOR_LEGACY_ACH_REMITTANCE;
}

export function isCheckRemittanceMethod(value: string | null | undefined): boolean {
  return value === "Check";
}

export function normalizeRemittanceMethod(value: string | null | undefined): string {
  const trimmed = String(value ?? "").trim();
  if (isAchRemittanceMethod(trimmed)) return "ACH";
  return trimmed;
}

export function vendorRemittanceMethodLabel(value: string | null | undefined): string {
  if (isAchRemittanceMethod(value)) return VENDOR_REMITTANCE_METHOD_LABELS.ACH;
  if (isCheckRemittanceMethod(value)) return VENDOR_REMITTANCE_METHOD_LABELS.Check;
  return String(value ?? "").trim() || "—";
}

export function isStandardVendorPaymentTerms(value: string | null | undefined): boolean {
  return (VENDOR_STANDARD_PAYMENT_TERMS as readonly string[]).includes(String(value ?? "").trim());
}

export function isExceptionVendorPaymentTerms(value: string | null | undefined): boolean {
  const terms = String(value ?? "").trim();
  return Boolean(terms) && !isStandardVendorPaymentTerms(terms);
}

export function formatRemitMailingAddress(input: {
  street?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}): string {
  const street = String(input.street ?? "").replace(/\s+/g, " ").trim();
  const city = String(input.city ?? "").replace(/\s+/g, " ").trim();
  const state = String(input.state ?? "").replace(/\s+/g, " ").trim().toUpperCase();
  const zip = String(input.zip ?? "").replace(/\s+/g, " ").trim();
  if (!street && !city && !state && !zip) return "";
  return [street, [city, [state, zip].filter(Boolean).join(" ")].filter(Boolean).join(", ")]
    .filter(Boolean)
    .join("\n");
}
