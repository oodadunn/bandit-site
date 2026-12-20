/**
 * Customer retail pricing for single-loop catalog SKUs.
 *
 * Checkout always recomputes unit amounts on the server from catalog weight
 * and quantity. Customer-facing copy shows bundle and pallet prices only.
 */
import { getStumpSpool, getWireSku, type WireSku } from "@/lib/wire-catalog";

export const MIN_BUNDLES_PER_SKU = 5;
export const MAX_BUNDLES_PER_SKU = 999;

/** Internal under-pallet factor used only to compute bundle prices. */
export const UNDER_PALLET_RATE_PER_LB = 1.9;
/** Internal full-pallet factor used only to compute bundle prices. */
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

export function clampBundleQuantity(quantity: number): number {
  const qty = Math.floor(Number(quantity));
  if (!Number.isFinite(qty)) return MIN_BUNDLES_PER_SKU;
  return Math.min(MAX_BUNDLES_PER_SKU, Math.max(MIN_BUNDLES_PER_SKU, qty));
}

export type QuantityPreset = {
  quantity: number;
  label: string;
  savingsCents: number | null;
};

export function quantityPresetsForSku(product: WireSku): QuantityPreset[] {
  if (product.bundlesPerGaylord != null && product.bundlesPerGaylord > 0) {
    const palletQty = product.bundlesPerGaylord;
    const under = retailQuoteForSku(product, MIN_BUNDLES_PER_SKU);
    const onePallet = retailQuoteForSku(product, palletQty);
    const twoPalletQty = Math.min(MAX_BUNDLES_PER_SKU, palletQty * 2);
    const twoPallet = retailQuoteForSku(product, twoPalletQty);
    const onePalletSavings =
      under.underPalletUnitCents * palletQty - (onePallet.fullPalletTotalCents ?? onePallet.lineTotalCents);
    const twoPalletSavings =
      under.underPalletUnitCents * twoPalletQty - twoPallet.lineTotalCents;
    return [
      { quantity: MIN_BUNDLES_PER_SKU, label: `${MIN_BUNDLES_PER_SKU} Bundles`, savingsCents: null },
      {
        quantity: palletQty,
        label: `1 Pallet (${palletQty} bundles)`,
        savingsCents: onePalletSavings > 0 ? onePalletSavings : null,
      },
      {
        quantity: twoPalletQty,
        label: `2 Pallets (${twoPalletQty} bundles)`,
        savingsCents: twoPalletSavings > 0 ? twoPalletSavings : null,
      },
    ];
  }

  return [
    { quantity: MIN_BUNDLES_PER_SKU, label: `${MIN_BUNDLES_PER_SKU} Bundles`, savingsCents: null },
    { quantity: 10, label: "10 Bundles", savingsCents: null },
    { quantity: 20, label: "20 Bundles", savingsCents: null },
  ];
}

export function palletUnlockNudge(product: WireSku, quantity: number): string | null {
  if (product.bundlesPerGaylord == null || product.bundlesPerGaylord <= 0) return null;
  const qty = Math.floor(quantity);
  if (qty >= product.bundlesPerGaylord) return null;
  const needed = product.bundlesPerGaylord - Math.max(0, qty);
  const palletQuote = retailQuoteForSku(product, product.bundlesPerGaylord);
  const bundlePrice = formatUsdFromCents(palletQuote.unitAmountCents);
  return `Add ${needed} more bundle${needed === 1 ? "" : "s"} to unlock full-pallet pricing (${bundlePrice}/bundle)`;
}
