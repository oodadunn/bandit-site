/**
 * Public pricing switch.
 *
 * Default is quote-on-request until Bandit Wire LLC Stripe keys and final
 * margins are ready. Flip NEXT_PUBLIC_PRICING_MODE=live to show customer
 * prices. Pallet discounts stay off until NEXT_PUBLIC_PALLET_DISCOUNTS=true.
 *
 * Vendor wholesale costs never belong in this module or any client bundle.
 */
export type PricingMode = "quote" | "live";

export function getPricingMode(): PricingMode {
  return process.env.NEXT_PUBLIC_PRICING_MODE === "live" ? "live" : "quote";
}

export function isLivePricingEnabled(): boolean {
  return getPricingMode() === "live";
}

export function isPalletDiscountEnabled(): boolean {
  return isLivePricingEnabled() && process.env.NEXT_PUBLIC_PALLET_DISCOUNTS === "true";
}

export const MIN_BUNDLES_PER_SKU = 5;

export function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

/**
 * Live customer prices are loaded only on the server from WIRE_CUSTOMER_PRICES_JSON
 * (sku -> { lessThanPallet, fullPallet }). Missing or invalid JSON keeps quote mode
 * behavior for that SKU.
 */
export type CustomerPrice = {
  lessThanPallet: number;
  fullPallet: number;
};

export function getCustomerPriceMap(): Record<string, CustomerPrice> {
  if (!isLivePricingEnabled()) return {};
  const raw = process.env.WIRE_CUSTOMER_PRICES_JSON;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, CustomerPrice>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function priceForQuantity(sku: string, quantity: number, gaylordQty: number | null): number | null {
  const map = getCustomerPriceMap();
  const row = map[sku];
  if (!row) return null;
  const usePallet = isPalletDiscountEnabled() && gaylordQty != null && quantity >= gaylordQty;
  return usePallet ? row.fullPallet : row.lessThanPallet;
}
