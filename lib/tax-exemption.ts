/**
 * Optional B2B tax-exemption capture for checkout and quote/lead forms.
 *
 * Checkout and quote submission never require the checkbox, certificate ID,
 * or issuing state. Values are trimmed and copied into Stripe metadata and
 * notification emails when present.
 */

export const TAX_EXEMPTION_HELPER =
  "We'll email you a quick prompt after your quote or order so you can reply once with your PDF exemption or resale certificate.";

export const TAX_EXEMPTION_ORDERS_EMAIL = "orders@banditwire.com";

export type TaxExemptionInput = {
  taxExempt?: unknown;
  tax_exempt?: unknown;
  taxExemptionId?: unknown;
  tax_exemption_id?: unknown;
  taxExemptionState?: unknown;
  tax_exemption_state?: unknown;
  companyName?: unknown;
  company_name?: unknown;
  company?: unknown;
};

export type TaxExemptionDetails = {
  taxExempt: boolean;
  taxExemptionId: string;
  taxExemptionState: string;
  companyName: string;
};

const MAX_ID_LENGTH = 120;
const MAX_STATE_LENGTH = 40;
const MAX_COMPANY_LENGTH = 200;

function asTrimmedString(value: unknown, maxLength: number): string {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).trim().slice(0, maxLength);
}

export function isTruthyFlag(value: unknown): boolean {
  if (value === true || value === 1) return true;
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized === "true" || normalized === "1" || normalized === "yes" || normalized === "on";
}

export function parseTaxExemption(input: TaxExemptionInput | null | undefined): TaxExemptionDetails {
  const source = input ?? {};
  const taxExempt = isTruthyFlag(source.taxExempt ?? source.tax_exempt);
  const taxExemptionId = asTrimmedString(source.taxExemptionId ?? source.tax_exemption_id, MAX_ID_LENGTH);
  const rawState = asTrimmedString(source.taxExemptionState ?? source.tax_exemption_state, MAX_STATE_LENGTH);
  const taxExemptionState = rawState.length === 2 ? rawState.toUpperCase() : rawState;
  const companyName = asTrimmedString(
    source.companyName ?? source.company_name ?? source.company,
    MAX_COMPANY_LENGTH
  );
  return { taxExempt, taxExemptionId, taxExemptionState, companyName };
}

export function taxExemptionMetadata(details: TaxExemptionDetails): Record<string, string> {
  const metadata: Record<string, string> = {
    tax_exempt: details.taxExempt ? "true" : "false",
    tax_exemption_id: details.taxExempt ? details.taxExemptionId : "",
    tax_exemption_state: details.taxExempt ? details.taxExemptionState : "",
  };
  if (details.companyName) metadata.company_name = details.companyName;
  return metadata;
}

export function taxExemptionFromMetadata(
  metadata: Record<string, string> | null | undefined
): TaxExemptionDetails {
  return parseTaxExemption({
    tax_exempt: metadata?.tax_exempt,
    tax_exemption_id: metadata?.tax_exemption_id,
    tax_exemption_state: metadata?.tax_exemption_state,
    company_name: metadata?.company_name,
  });
}

export function formatTaxExemptionStatus(details: TaxExemptionDetails): string {
  if (!details.taxExempt) return "Taxable / Not provided";
  const parts = ["Requested — awaiting PDF certificate"];
  if (details.taxExemptionId) parts.push(`Certificate ID: ${details.taxExemptionId}`);
  if (details.taxExemptionState) parts.push(`Issuing state: ${details.taxExemptionState}`);
  return parts.join(" · ");
}

export function customerTaxExemptionCallout(details: TaxExemptionDetails): string | null {
  if (!details.taxExempt) return null;
  const extras: string[] = [];
  if (details.taxExemptionId) extras.push(`certificate ID ${details.taxExemptionId}`);
  if (details.taxExemptionState) extras.push(`issuing state ${details.taxExemptionState}`);
  const provided = extras.length ? ` You listed ${extras.join(" and ")}.` : "";
  return [
    "Tax-exempt purchase: please reply to this email (or write to orders@banditwire.com) with a PDF of your tax-exemption or resale certificate so Bandit Wire has it on file for this order and future orders.",
    provided.trim(),
  ]
    .filter(Boolean)
    .join("");
}

export function internalTaxExemptionLines(details: TaxExemptionDetails): string[] {
  if (!details.taxExempt) {
    return ["Tax exemption: Taxable / Not provided"];
  }
  return [
    "Tax exemption: Requested — awaiting PDF certificate",
    `Certificate ID: ${details.taxExemptionId || "Not provided"}`,
    `Issuing state: ${details.taxExemptionState || "Not provided"}`,
  ];
}

export function taxExemptionNoteLines(details: TaxExemptionDetails): string[] {
  if (!details.taxExempt && !details.taxExemptionId && !details.taxExemptionState) {
    return [];
  }
  return internalTaxExemptionLines(details);
}

export function appendTaxExemptionToNotes(
  existing: string | null | undefined,
  details: TaxExemptionDetails
): string | null {
  const lines = taxExemptionNoteLines(details);
  const base = existing?.trim() || "";
  if (!lines.length) return base || null;
  if (base.includes("Tax exemption:")) return base;
  return [base, ...lines].filter(Boolean).join("\n");
}
