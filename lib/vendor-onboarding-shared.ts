export const VENDOR_APPLY_PATH = "/vendors/apply";
export const VENDOR_APPLY_URL = "https://www.banditwire.com/vendors/apply";
export const W9_MAX_BYTES = 10 * 1024 * 1024;

export const VENDOR_PRODUCT_LINES = [
  "Single-Loop Bale Ties",
  "Auto-Tie Box Wire",
  "Stand / Stump Wire",
  "Double-Loop Ties",
  "Other",
] as const;

export const VENDOR_PAYMENT_TERMS = ["Net 15", "Net 30", "Net 45", "Prepay", "Due on Receipt"] as const;
export const VENDOR_REMITTANCE_METHODS = ["ACH via Mercury", "Check"] as const;

export function vendorApplyUrl(token?: string | null): string {
  if (!token) return VENDOR_APPLY_URL;
  return `${VENDOR_APPLY_URL}?token=${encodeURIComponent(token)}`;
}
