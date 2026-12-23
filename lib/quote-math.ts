/**
 * Admin-only Order-to-Cash quote math.
 * Customer pages and emails must never import this module.
 */

export const DEFAULT_QUOTE_MARGIN_PCT = 25;

export const FREIGHT_MARKUP_MODES = ["full_delivered", "wire_only"] as const;
export type FreightMarkupMode = (typeof FREIGHT_MARKUP_MODES)[number];

export const DEFAULT_FREIGHT_MARKUP_MODE: FreightMarkupMode = "full_delivered";

export function isFreightMarkupMode(value: unknown): value is FreightMarkupMode {
  return value === "full_delivered" || value === "wire_only";
}

export function normalizeFreightMarkupMode(value: unknown): FreightMarkupMode {
  return isFreightMarkupMode(value) ? value : DEFAULT_FREIGHT_MARKUP_MODE;
}

export function retailFromCostCents(costCents: number, marginPct = DEFAULT_QUOTE_MARGIN_PCT): number {
  const cost = Math.max(0, Math.round(costCents));
  const margin = Number.isFinite(marginPct) ? marginPct : DEFAULT_QUOTE_MARGIN_PCT;
  const divisor = 1 - margin / 100;
  if (divisor <= 0) throw new Error("Target margin must be below 100%.");
  return Math.round(cost / divisor);
}

export type QuoteMathInput = {
  wireCostCents?: number | null;
  freightCostCents?: number | null;
  deliveredCostCents?: number | null;
  marginPct?: number | null;
  freightMarkupMode?: FreightMarkupMode | string | null;
  overrideCents?: number | null;
};

export type QuoteMathBreakdown = {
  wireCostCents: number;
  freightCostCents: number;
  landedCostCents: number;
  marginPct: number;
  freightMarkupMode: FreightMarkupMode;
  wireRetailCents: number;
  freightInQuoteCents: number;
  freightQuoteLabel: string;
  calculatedCustomerTotalCents: number;
  customerTotalCents: number;
  overrideActive: boolean;
  overrideCents: number | null;
  grossProfitCents: number;
  grossMarginPct: number;
};

function centsOrZero(value: number | null | undefined): number {
  if (value == null || !Number.isFinite(value)) return 0;
  return Math.max(0, Math.round(value));
}

export function quoteMathBreakdown(input: QuoteMathInput): QuoteMathBreakdown | null {
  const marginPct = input.marginPct != null && Number.isFinite(input.marginPct) ? Number(input.marginPct) : DEFAULT_QUOTE_MARGIN_PCT;
  const mode = normalizeFreightMarkupMode(input.freightMarkupMode);
  const hasWire = input.wireCostCents != null && Number.isFinite(input.wireCostCents);
  const hasFreight = input.freightCostCents != null && Number.isFinite(input.freightCostCents);
  const delivered = input.deliveredCostCents != null && Number.isFinite(input.deliveredCostCents)
    ? Math.max(0, Math.round(input.deliveredCostCents))
    : null;

  let wireCostCents = hasWire ? centsOrZero(input.wireCostCents) : 0;
  let freightCostCents = hasFreight ? centsOrZero(input.freightCostCents) : 0;
  let landedCostCents: number | null = null;

  if (hasWire || hasFreight) {
    landedCostCents = wireCostCents + freightCostCents;
  } else if (delivered != null) {
    wireCostCents = delivered;
    freightCostCents = 0;
    landedCostCents = delivered;
  }

  if (landedCostCents == null) return null;

  const wireRetailCents = retailFromCostCents(wireCostCents, marginPct);
  let freightInQuoteCents: number;
  let calculatedCustomerTotalCents: number;
  let freightQuoteLabel: string;

  if (mode === "wire_only") {
    freightInQuoteCents = freightCostCents;
    calculatedCustomerTotalCents = wireRetailCents + freightCostCents;
    freightQuoteLabel = "Pass-through at cost";
  } else {
    calculatedCustomerTotalCents = retailFromCostCents(landedCostCents, marginPct);
    freightInQuoteCents = calculatedCustomerTotalCents - wireRetailCents;
    freightQuoteLabel = `@ ${marginPct}% GM`;
  }

  const overrideCents =
    input.overrideCents != null && Number.isFinite(input.overrideCents) ? Math.max(0, Math.round(input.overrideCents)) : null;
  const overrideActive = overrideCents != null;
  const customerTotalCents = overrideActive ? overrideCents : calculatedCustomerTotalCents;
  const grossProfitCents = customerTotalCents - landedCostCents;
  const grossMarginPct = customerTotalCents > 0 ? Math.round((grossProfitCents / customerTotalCents) * 1000) / 10 : 0;

  return {
    wireCostCents,
    freightCostCents,
    landedCostCents,
    marginPct,
    freightMarkupMode: mode,
    wireRetailCents,
    freightInQuoteCents,
    freightQuoteLabel,
    calculatedCustomerTotalCents,
    customerTotalCents,
    overrideActive,
    overrideCents,
    grossProfitCents,
    grossMarginPct,
  };
}

export function customerTotalFromQuoteMath(input: QuoteMathInput): number | null {
  return quoteMathBreakdown(input)?.customerTotalCents ?? null;
}

export function dollarsToCentsOrNull(value: string | number | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}
