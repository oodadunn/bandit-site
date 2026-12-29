/**
 * Customer retail pricing for single-loop catalog SKUs.
 *
 * Checkout always recomputes unit amounts on the server from catalog weight
 * and quantity. Customer-facing copy shows bundle and pallet prices only.
 *
 * Published retail rates come from the private pricing engine when available.
 * Fallback defaults stay deterministic when Supabase is not configured.
 */
import { horizontalRetailQuote } from "@/lib/horizontal-retail";
import { getBoxWire, getStumpSpool, getWireSku, type WireSku } from "@/lib/wire-catalog";
import { lookupSkuRecord } from "@/lib/bandit-sku";

export const MIN_BUNDLES_PER_SKU = 5;
export const MAX_BUNDLES_PER_SKU = 999;

/** Fallback under-pallet retail factor used only to compute bundle prices. */
export const UNDER_PALLET_RATE_PER_LB = 1.9;
/** Fallback full-pallet retail factor used only to compute bundle prices. */
export const FULL_PALLET_RATE_PER_LB = 1.76;

export type SkuRetailOverride = {
  underPalletUnitCents?: number;
  fullPalletUnitCents?: number;
};

export type PublishedRetailSnapshot = {
  underPalletRetailPerLb: number;
  fullPalletRetailPerLb: number;
  stumpRetailPerSpool: number | null;
  boxRetailPer100lb: number | null;
  skuOverrides: Record<string, SkuRetailOverride>;
  source: "published" | "fallback";
  effectiveDate: string | null;
};

const FALLBACK_SNAPSHOT: PublishedRetailSnapshot = {
  underPalletRetailPerLb: UNDER_PALLET_RATE_PER_LB,
  fullPalletRetailPerLb: FULL_PALLET_RATE_PER_LB,
  stumpRetailPerSpool: 2215.2,
  boxRetailPer100lb: 139.33,
  skuOverrides: {},
  source: "fallback",
  effectiveDate: "2027-01-04",
};

let activeSnapshot: PublishedRetailSnapshot = { ...FALLBACK_SNAPSHOT, skuOverrides: {} };

export function getFallbackRetailSnapshot(): PublishedRetailSnapshot {
  return { ...FALLBACK_SNAPSHOT, skuOverrides: {} };
}

export function getActiveRetailSnapshot(): PublishedRetailSnapshot {
  return activeSnapshot;
}

/** Apply published customer retail rates. Never pass vendor cost or margin here. */
export function applyRetailSnapshot(snapshot: PublishedRetailSnapshot | null | undefined): void {
  if (!snapshot) {
    activeSnapshot = getFallbackRetailSnapshot();
    return;
  }
  activeSnapshot = {
    underPalletRetailPerLb: snapshot.underPalletRetailPerLb || UNDER_PALLET_RATE_PER_LB,
    fullPalletRetailPerLb: snapshot.fullPalletRetailPerLb || FULL_PALLET_RATE_PER_LB,
    stumpRetailPerSpool: snapshot.stumpRetailPerSpool ?? null,
    boxRetailPer100lb: snapshot.boxRetailPer100lb ?? null,
    skuOverrides: snapshot.skuOverrides ?? {},
    source: snapshot.source,
    effectiveDate: snapshot.effectiveDate ?? null,
  };
}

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

export function unitRateFromBundleCents(
  bundleCents: number,
  divisor: number | null | undefined
): number | null {
  if (!Number.isFinite(bundleCents) || divisor == null || !Number.isFinite(divisor) || divisor <= 0) {
    return null;
  }
  return bundleCents / 100 / divisor;
}

export function formatUnitRate(rate: number | null, unit: "lb" | "tie"): string | null {
  if (rate == null || !Number.isFinite(rate)) return null;
  return `${formatUsd(rate)}/${unit}`;
}

export function formatBundleUnitRates(
  bundleCents: number,
  weightLb: number | null | undefined,
  tiesPerBundle?: number | null
): string {
  return [
    formatUnitRate(unitRateFromBundleCents(bundleCents, weightLb), "lb"),
    formatUnitRate(unitRateFromBundleCents(bundleCents, tiesPerBundle), "tie"),
  ]
    .filter(Boolean)
    .join(" · ");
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
  const snapshot = getActiveRetailSnapshot();
  return tier === "full_pallet" ? snapshot.fullPalletRetailPerLb : snapshot.underPalletRetailPerLb;
}

function skuUnitCents(product: WireSku, tier: BundleTier): number {
  const snapshot = getActiveRetailSnapshot();
  const override = lookupSkuRecord(snapshot.skuOverrides, product.sku);
  if (tier === "full_pallet") {
    if (override?.fullPalletUnitCents != null) return override.fullPalletUnitCents;
    return unitAmountCentsForWeight(product.weightLb, snapshot.fullPalletRetailPerLb);
  }
  if (override?.underPalletUnitCents != null) return override.underPalletUnitCents;
  return unitAmountCentsForWeight(product.weightLb, snapshot.underPalletRetailPerLb);
}

export function retailQuoteForSku(product: WireSku, quantity: number): RetailQuote {
  const qty = Math.floor(quantity);
  const tier = bundleTier(qty, product.bundlesPerGaylord);
  const ratePerLb = ratePerLbForTier(tier);
  const underPalletUnitCents = skuUnitCents(product, "under_pallet");
  const fullPalletUnitCents =
    product.bundlesPerGaylord != null ? skuUnitCents(product, "full_pallet") : null;
  const unitAmountCents = tier === "full_pallet" && fullPalletUnitCents != null ? fullPalletUnitCents : underPalletUnitCents;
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

export function lineTotalForQuantity(sku: string, quantity: number, gaylordQty: number | null): number | null {
  const product = getWireSku(sku);
  if (product) {
    return retailQuoteForSku(product, quantity).lineTotalCents / 100;
  }
  const horizontal = horizontalRetailQuote(sku, quantity);
  if (horizontal?.lineTotalCents != null) return horizontal.lineTotalCents / 100;
  if (getStumpSpool(sku) || getBoxWire(sku)) return null;
  void gaylordQty;
  return null;
}

/** Dollar unit price for quote records. High-tensile spools stay quote on request. */
export function priceForQuantity(sku: string, quantity: number, gaylordQty: number | null): number | null {
  const product = getWireSku(sku);
  if (product) {
    return retailQuoteForSku(product, quantity).unitAmountCents / 100;
  }
  const horizontal = horizontalRetailQuote(sku, quantity);
  if (horizontal?.unitAmountCents != null) return horizontal.unitAmountCents / 100;
  if (getStumpSpool(sku) || getBoxWire(sku)) return null;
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
  "Wire prices are before freight. Single-loop wire ships via LTL freight. Request a freight-included quote and we will confirm the exact delivered total to your loading dock, or with liftgate delivery if you don't have a dock or forklift.";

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
