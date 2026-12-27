import { isValidEmail, type FieldIssue } from "@/lib/form-field-errors";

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

function cleanSharedText(value: unknown, max = 200): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

export function parseWarehouseZips(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(",") : String(value ?? "");
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map((zip) => zip.trim())
        .filter((zip) => /^\d{5}(?:-\d{4})?$/.test(zip))
    )
  );
}

export function parseProductLines(value: unknown): string[] {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  return Array.from(
    new Set(
      list
        .map((item) => cleanSharedText(item, 80))
        .filter((item) => (VENDOR_PRODUCT_LINES as readonly string[]).includes(item))
    )
  );
}

export type VendorApplyFieldInput = {
  legal_name: string;
  contact_name: string;
  email: string;
  phone: string;
  remit_email: string;
  payment_terms: string;
  requested_payment_terms?: string;
  remittance_method: string;
  warehouse_zips: unknown;
  lead_time_days: unknown;
  product_lines: unknown;
};

export function vendorApplyFieldIssues(input: VendorApplyFieldInput): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (!cleanSharedText(input.legal_name, 180)) {
    issues.push({
      id: "legal_name",
      message: "Enter the company legal name",
      targetId: "vendor-apply-legal-name",
    });
  }
  if (!cleanSharedText(input.contact_name, 120)) {
    issues.push({
      id: "contact_name",
      message: "Enter the primary sales / orders contact",
      targetId: "vendor-apply-contact-name",
    });
  }
  if (!isValidEmail(cleanSharedText(input.email, 180))) {
    issues.push({
      id: "email",
      message: "Enter a valid contact email",
      targetId: "vendor-apply-email",
    });
  }
  if (!cleanSharedText(input.phone, 40)) {
    issues.push({
      id: "phone",
      message: "Enter the contact phone",
      targetId: "vendor-apply-phone",
    });
  }
  if (!isValidEmail(cleanSharedText(input.remit_email, 180))) {
    issues.push({
      id: "remit_email",
      message: "Enter a valid accounts receivable / remittance email",
      targetId: "vendor-apply-remit-email",
    });
  }

  const paymentTerms = cleanSharedText(input.payment_terms, 80);
  const requestedTerms = cleanSharedText(input.requested_payment_terms, 80);
  if (!paymentTerms) {
    issues.push({
      id: "payment_terms",
      message: "Choose payment terms",
      targetId: "vendor-apply-payment-terms",
    });
  } else if (paymentTerms === VENDOR_OTHER_PAYMENT_TERMS && !requestedTerms) {
    issues.push({
      id: "requested_payment_terms",
      message: "Enter the requested payment terms",
      targetId: "vendor-apply-requested-payment-terms",
    });
  }

  const remittanceMethod = String(input.remittance_method ?? "").trim();
  if (
    remittanceMethod &&
    !(VENDOR_REMITTANCE_METHODS as readonly string[]).includes(remittanceMethod) &&
    remittanceMethod !== VENDOR_LEGACY_ACH_REMITTANCE
  ) {
    issues.push({
      id: "remittance_method",
      message: "Choose ACH (Direct Deposit) or Check as the remittance method",
      targetId: "vendor-apply-remittance-method",
    });
  }

  const zipRaw = Array.isArray(input.warehouse_zips)
    ? input.warehouse_zips.join(", ")
    : String(input.warehouse_zips ?? "");
  if (!zipRaw.trim()) {
    issues.push({
      id: "warehouse_zips",
      message: "Enter at least one ship-from warehouse ZIP code",
      targetId: "vendor-apply-warehouse-zips",
    });
  } else if (!parseWarehouseZips(input.warehouse_zips).length) {
    issues.push({
      id: "warehouse_zips",
      message: "Enter valid 5-digit ship-from warehouse ZIP codes, separated by commas",
      targetId: "vendor-apply-warehouse-zips",
    });
  }

  const leadRaw = String(input.lead_time_days ?? "").trim();
  if (!leadRaw) {
    issues.push({
      id: "lead_time_days",
      message: "Enter the typical order-to-ship lead time in business days",
      targetId: "vendor-apply-lead-time",
    });
  } else {
    const lead = Number(leadRaw);
    if (!Number.isInteger(lead) || lead < 0 || lead > 90) {
      issues.push({
        id: "lead_time_days",
        message: "Lead time must be a whole number of business days from 0 to 90",
        targetId: "vendor-apply-lead-time",
      });
    }
  }

  if (!parseProductLines(input.product_lines).length) {
    issues.push({
      id: "product_lines",
      message: "Select at least one product or service supplied",
      targetId: "vendor-apply-product-lines",
    });
  }

  return issues;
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
