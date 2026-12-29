/**
 * Shared retail math for vendor-cost → customer price.
 * Preview and publish must call these helpers so bundle totals match to the penny.
 *
 * Bundle cents use the exact retail rate (cost / (1 - margin)), then round the
 * finished bundle/pallet amount. Rounding $/lb to cents first can drift by
 * more than $0.30 on a heavy bundle.
 */
import {
  formatUsdFromCents,
  getFallbackRetailSnapshot,
  unitAmountCentsForWeight,
  type PublishedRetailSnapshot,
} from "@/lib/pricing";
import { WIRE_CATALOG } from "@/lib/wire-catalog";
import { lookupSkuRecord } from "@/lib/bandit-sku";
import type { SkuCostOverride } from "@/lib/vendor-pricing-parser";

export const DEFAULT_MARGIN = 0.25;

export type ComputedRetail = {
  defaultMargin: number;
  fullPalletRetailPerLb: number;
  underPalletRetailPerLb: number;
  stumpRetailPerSpool: number | null;
  boxRetailPer100lb: number | null;
  skuRetailOverrides: Record<string, { underPalletUnitCents: number; fullPalletUnitCents?: number }>;
};

export type RetailComparisonRow = {
  sku: string;
  oldBundle: string;
  newBundle: string;
  oldPallet: string | null;
  newPallet: string | null;
};

export function retailFromCost(cost: number, margin = DEFAULT_MARGIN): number {
  if (margin >= 1) throw new Error("Margin must be less than 1.");
  return cost / (1 - margin);
}

export function roundRetailRate(rate: number): number {
  return Math.round(rate * 100) / 100;
}

export function applyCwtIncrease(currentPerLb: number, cwtIncreasePerLb: number): number {
  return Math.round((currentPerLb + cwtIncreasePerLb) * 10000) / 10000;
}

export function computeRetailFromCosts(
  parsed: {
    fullPalletPerLb: number | null;
    underPalletPerLb: number | null;
    stumpPerSpool: number | null;
    boxPer100lb: number | null;
    skuOverrides?: Record<string, SkuCostOverride>;
  },
  margin = DEFAULT_MARGIN,
  snapshot: PublishedRetailSnapshot = getFallbackRetailSnapshot()
): ComputedRetail {
  const fullCost = parsed.fullPalletPerLb ?? snapshot.fullPalletRetailPerLb * (1 - margin);
  const underCost = parsed.underPalletPerLb ?? snapshot.underPalletRetailPerLb * (1 - margin);
  const fullExact = retailFromCost(fullCost, margin);
  const underExact = retailFromCost(underCost, margin);
  const skuRetailOverrides: ComputedRetail["skuRetailOverrides"] = {};

  for (const product of WIRE_CATALOG) {
    const override = lookupSkuRecord(parsed.skuOverrides, product.sku);
    const underUnit =
      override?.underPalletPriceUsd != null
        ? Math.round(retailFromCost(override.underPalletPriceUsd, margin) * 100)
        : unitAmountCentsForWeight(product.weightLb, underExact);
    const fullUnit =
      product.bundlesPerGaylord == null
        ? undefined
        : override?.fullPalletPriceUsd != null
          ? Math.round(retailFromCost(override.fullPalletPriceUsd, margin) * 100)
          : unitAmountCentsForWeight(product.weightLb, fullExact);
    skuRetailOverrides[product.sku] = {
      underPalletUnitCents: underUnit,
      ...(fullUnit != null ? { fullPalletUnitCents: fullUnit } : {}),
    };
  }

  return {
    defaultMargin: margin,
    fullPalletRetailPerLb: roundRetailRate(fullExact),
    underPalletRetailPerLb: roundRetailRate(underExact),
    stumpRetailPerSpool: parsed.stumpPerSpool != null ? Math.round(retailFromCost(parsed.stumpPerSpool, margin) * 100) / 100 : null,
    boxRetailPer100lb: parsed.boxPer100lb != null ? Math.round(retailFromCost(parsed.boxPer100lb, margin) * 100) / 100 : null,
    skuRetailOverrides,
  };
}

function quoteFromComputed(
  product: (typeof WIRE_CATALOG)[number],
  computed: ComputedRetail
): { underPalletUnitCents: number; fullPalletTotalCents: number | null } {
  const override = computed.skuRetailOverrides[product.sku];
  const underPalletUnitCents =
    override?.underPalletUnitCents ?? unitAmountCentsForWeight(product.weightLb, computed.underPalletRetailPerLb);
  const fullPalletUnitCents =
    product.bundlesPerGaylord == null
      ? null
      : override?.fullPalletUnitCents ?? unitAmountCentsForWeight(product.weightLb, computed.fullPalletRetailPerLb);
  return {
    underPalletUnitCents,
    fullPalletTotalCents:
      fullPalletUnitCents != null && product.bundlesPerGaylord != null
        ? fullPalletUnitCents * product.bundlesPerGaylord
        : null,
  };
}

function quoteFromSnapshot(
  product: (typeof WIRE_CATALOG)[number],
  snapshot: PublishedRetailSnapshot
): { underPalletUnitCents: number; fullPalletTotalCents: number | null } {
  const override = lookupSkuRecord(snapshot.skuOverrides, product.sku);
  const underPalletUnitCents =
    override?.underPalletUnitCents ?? unitAmountCentsForWeight(product.weightLb, snapshot.underPalletRetailPerLb);
  const fullPalletUnitCents =
    product.bundlesPerGaylord == null
      ? null
      : override?.fullPalletUnitCents ?? unitAmountCentsForWeight(product.weightLb, snapshot.fullPalletRetailPerLb);
  return {
    underPalletUnitCents,
    fullPalletTotalCents:
      fullPalletUnitCents != null && product.bundlesPerGaylord != null
        ? fullPalletUnitCents * product.bundlesPerGaylord
        : null,
  };
}

export function comparisonRowsForMargin(
  parsed: {
    fullPalletPerLb: number | null;
    underPalletPerLb: number | null;
    stumpPerSpool: number | null;
    boxPer100lb: number | null;
    skuOverrides?: Record<string, SkuCostOverride>;
  },
  margin = DEFAULT_MARGIN,
  previous: PublishedRetailSnapshot = getFallbackRetailSnapshot()
): RetailComparisonRow[] {
  const next = computeRetailFromCosts(parsed, margin, previous);
  return WIRE_CATALOG.map((product) => {
    const oldQuote = quoteFromSnapshot(product, previous);
    const newQuote = quoteFromComputed(product, next);
    return {
      sku: product.sku,
      oldBundle: formatUsdFromCents(oldQuote.underPalletUnitCents),
      newBundle: formatUsdFromCents(newQuote.underPalletUnitCents),
      oldPallet: oldQuote.fullPalletTotalCents != null ? formatUsdFromCents(oldQuote.fullPalletTotalCents) : null,
      newPallet: newQuote.fullPalletTotalCents != null ? formatUsdFromCents(newQuote.fullPalletTotalCents) : null,
    };
  });
}
