/**
 * Public customer retail pricing for single-loop catalog SKUs.
 *
 * Rates are published customer prices per pound. Checkout always recomputes
 * unit amounts on the server from catalog weight and quantity.
 */
import { getStumpSpool, getWireSku, type WireSku } from "@/lib/wire-catalog";

export const MIN_BUNDLES_PER_SKU = 5;
export const MAX_BUNDLES_PER_SKU = 999;

/** Under-pallet retail rate: $1.90 / lb */
export const UNDER_PALLET_RATE_PER_LB = 1.9;
/** Full-pallet retail rate: $1.76 / lb */
export const FULL_PALLET_RATE_PER_LB = 1.76;

export type BundleTier = "under_pallet" | "full_pallet";

export type RetailQuote = {
  sku: string;
  quantity: number;
  weightLb: number;
  bundlesPerGaylord: number | null;
  tier: BundleTier;
  ratePerLb: number;
  unitAmountCents: number;
  lineTotalCents: number;
  underPalletUnitCents: number;
  fullPalletUnitCents: number | null;
  fullPalletTotalCents: number | null;
};

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

export function formatUsdFromCents(cents: number): string {
  return formatUsd(cents / 100);
}

export function unitAmountCentsForWeight(weightLb: number, ratePerLb: number): number {
  return Math.round(weightLb * ratePerLb * 100);
}

export function bundleTier(quantity: number, bundlesPerGaylord: number | null): BundleTier {
  if (bundlesPerGaylord != null && bundlesPerGaylord > 0 && quantity >= bundlesPerGaylord) {
    return "full_pallet";
  }
  return "under_pallet";
}

export function ratePerLbForTier(tier: BundleTier): number {
  return tier === "full_pallet" ? FULL_PALLET_RATE_PER_LB : UNDER_PALLET_RATE_PER_LB;
}

export function retailQuoteForSku(product: WireSku, quantity: number): RetailQuote {
  const qty = Math.floor(quantity);
  const tier = bundleTier(qty, product.bundlesPerGaylord);
  const ratePerLb = ratePerLbForTier(tier);
  const unitAmountCents = unitAmountCentsForWeight(product.weightLb, ratePerLb);
  const underPalletUnitCents = unitAmountCentsForWeight(product.weightLb, UNDER_PALLET_RATE_PER_LB);
  const fullPalletUnitCents =
    product.bundlesPerGaylord != null
      ? unitAmountCentsForWeight(product.weightLb, FULL_PALLET_RATE_PER_LB)
      : null;
  const fullPalletTotalCents =
    fullPalletUnitCents != null && product.bundlesPerGaylord != null
      ? fullPalletUnitCents * product.bundlesPerGaylord
      : null;

  return {
    sku: product.sku,
    quantity: qty,
    weightLb: product.weightLb,
    bundlesPerGaylord: product.bundlesPerGaylord,
    tier,
    ratePerLb,
    unitAmountCents,
    lineTotalCents: unitAmountCents * qty,
    underPalletUnitCents,
    fullPalletUnitCents,
    fullPalletTotalCents,
  };
}

export function retailQuoteForSkuId(sku: string, quantity: number): RetailQuote | null {
  const product = getWireSku(sku);
  if (!product) return null;
  return retailQuoteForSku(product, quantity);
}

/** Dollar unit price for quote records. Catalog SKUs always resolve; stump stays quote-only. */
export function priceForQuantity(sku: string, quantity: number, gaylordQty: number | null): number | null {
  const product = getWireSku(sku);
  if (product) {
    return retailQuoteForSku(product, quantity).unitAmountCents / 100;
  }
  if (getStumpSpool(sku)) return null;
  void gaylordQty;
  return null;
}

export function isLivePricingEnabled(): boolean {
  return true;
}

export function isPalletDiscountEnabled(): boolean {
  return true;
}

export const FREIGHT_CHECKOUT_NOTE =
  "Wire prices are before freight. LTL freight is confirmed prior to dispatch or billed on a custom freight quote. Use Request Quote for custom freight, stump wire, or multi-pallet quotes.";

export const RETAIL_RATE_COPY = {
  underPallet: "$1.90 / lb under a full pallet",
  fullPallet: "$1.76 / lb at full-pallet quantity",
} as const;
