/**
 * Direct Stripe Checkout is paused until LTL freight can be calculated
 * at checkout. Quote-only mode is the default. Set
 * NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED=true to restore card and ACH checkout.
 */

export const DIRECT_CHECKOUT_PAUSED_MESSAGE =
  "Online checkout is paused while we finalize delivered freight pricing. Please submit a fast freight-included quote request and we'll confirm your delivered total right away.";

export const QUOTE_CTA_LABEL = "Request Delivered Quote";
export const QUOTE_CTA_ALT_LABEL = "Get Freight-Included Quote";

export const LTL_FREIGHT_QUOTE_COPY =
  "Wire ships via LTL freight. We quote the exact delivered freight to your loading dock — or with liftgate delivery if you don't have a dock or forklift — so you never overpay on shipping. Published bundle, pallet, carton, skid, and spool prices are the wire subtotal before freight, except 24-spool truckload stem pricing marked delivered.";

export function isDirectCheckoutEnabled(): boolean {
  return process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED === "true";
}

export function directCheckoutPausedResult(): { ok: false; status: 503; error: string } {
  return { ok: false, status: 503, error: DIRECT_CHECKOUT_PAUSED_MESSAGE };
}
