import type Stripe from "stripe";
import { resolveRecurringInterval, cadenceLabel, type AutoDeliveryCadence } from "@/lib/auto-delivery";
import {
  MAX_BUNDLES_PER_SKU,
  MIN_BUNDLES_PER_SKU,
  retailQuoteForSku,
  type BundleTier,
} from "@/lib/pricing";
import { directCheckoutPausedResult, isDirectCheckoutEnabled } from "@/lib/direct-checkout";
import { getSiteBaseUrl, getStripe } from "@/lib/stripe";
import { parseTaxExemption, taxExemptionMetadata, type TaxExemptionInput } from "@/lib/tax-exemption";
import { getBoxWire, getStumpSpool, getWireSku } from "@/lib/wire-catalog";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { parseSmsOptIn } from "@/lib/sms-compliance";

export type CheckoutItemInput = {
  sku?: string;
  productId?: string;
  quantity?: number;
};

export type CheckoutRequestBody = TaxExemptionInput & {
  mode?: "payment" | "subscription";
  items?: CheckoutItemInput[];
  cadence?: AutoDeliveryCadence | string | null;
  customWeeks?: number | null;
  custom_weeks?: number | null;
  email?: string;
  sms_opt_in?: boolean | string | null;
};

export type NormalizedCheckoutItem = {
  sku: string;
  name: string;
  quantity: number;
  unitAmountCents: number;
  lineTotalCents: number;
  tier: BundleTier;
  weightLb: number;
};

export function normalizeCheckoutItems(items: CheckoutItemInput[] | undefined):
  | { ok: true; items: NormalizedCheckoutItem[] }
  | { ok: false; error: string } {
  if (!items?.length) return { ok: false, error: "Add at least one catalog SKU." };
  if (items.length > 20) return { ok: false, error: "Checkout supports up to 20 SKU lines." };

  const normalized: NormalizedCheckoutItem[] = [];
  for (const item of items) {
    const sku = (item.sku || item.productId || "").trim();
    if (!sku) return { ok: false, error: "Each line needs a SKU." };
    if (getStumpSpool(sku)) {
      return { ok: false, error: "Stand / stump / stem wire is quote-only. Use Request Quote for spool orders." };
    }
    if (getBoxWire(sku)) {
      return { ok: false, error: "Box wire is quote-only. Use Request Quote for carton or skid orders." };
    }
    const product = getWireSku(sku);
    if (!product) return { ok: false, error: `Unknown SKU: ${sku}` };
    const quantity = Math.floor(Number(item.quantity));
    if (!Number.isFinite(quantity) || quantity < MIN_BUNDLES_PER_SKU || quantity > MAX_BUNDLES_PER_SKU) {
      return {
        ok: false,
        error: `${product.sku} quantity must be between ${MIN_BUNDLES_PER_SKU} and ${MAX_BUNDLES_PER_SKU} bundles.`,
      };
    }
    const quote = retailQuoteForSku(product, quantity);
    normalized.push({
      sku: product.sku,
      name: `${product.sku} · ${product.name}`,
      quantity,
      unitAmountCents: quote.unitAmountCents,
      lineTotalCents: quote.lineTotalCents,
      tier: quote.tier,
      weightLb: product.weightLb,
    });
  }
  return { ok: true, items: normalized };
}

function compactItemsMetadata(items: NormalizedCheckoutItem[]): string {
  return JSON.stringify(
    items.map((item) => ({
      sku: item.sku,
      quantity: item.quantity,
      tier: item.tier,
      unit_amount_cents: item.unitAmountCents,
    }))
  ).slice(0, 500);
}

export async function createCheckoutSession(body: CheckoutRequestBody): Promise<
  | { ok: true; url: string; id: string }
  | { ok: false; status: number; error: string }
> {
  if (!isDirectCheckoutEnabled()) {
    return directCheckoutPausedResult();
  }

  const mode = body.mode === "subscription" ? "subscription" : "payment";
  await ensurePublishedRetailRates();
  const parsed = normalizeCheckoutItems(body.items);
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };

  const stripe = getStripe();
  if (!stripe) {
    return { ok: false, status: 503, error: "Checkout is unavailable until Stripe is configured." };
  }

  const customWeeks = body.customWeeks ?? body.custom_weeks ?? null;
  const recurring = mode === "subscription" ? resolveRecurringInterval(body.cadence, customWeeks) : null;
  if (mode === "subscription" && !recurring) {
    return { ok: false, status: 400, error: "Choose a recurring cadence. Custom cadence must be 1–12 weeks." };
  }

  const baseUrl = getSiteBaseUrl();
  const taxExemption = parseTaxExemption(body);
  const metadata: Record<string, string> = {
    source: "banditwire.com",
    checkout_mode: mode,
    items: compactItemsMetadata(parsed.items),
    sku: parsed.items[0]?.sku ?? "",
    quantity: String(parsed.items[0]?.quantity ?? ""),
    bundle_tier: parsed.items[0]?.tier ?? "",
    cadence: mode === "subscription" ? String(body.cadence ?? "") : "one_time",
    custom_weeks: mode === "subscription" && body.cadence === "custom" ? String(customWeeks ?? "") : "",
    cadence_label: mode === "subscription" ? cadenceLabel(body.cadence, customWeeks) : "One-time",
    ...taxExemptionMetadata(taxExemption),
    sms_opt_in: parseSmsOptIn(body.sms_opt_in) ? "yes" : "no",
  };

  const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = parsed.items.map((item) => ({
    quantity: item.quantity,
    price_data: {
      currency: "usd",
      unit_amount: item.unitAmountCents,
      product_data: {
        name: item.name,
        description:
          item.tier === "full_pallet"
            ? "Full-pallet retail rate. Price before freight."
            : "Under-pallet retail rate. Price before freight.",
        metadata: { sku: item.sku, bundle_tier: item.tier },
      },
      ...(recurring
        ? { recurring: { interval: recurring.interval, interval_count: recurring.interval_count } }
        : {}),
    },
  }));

  // Stripe API 2026-12-16.endive removed payment_method_types on Checkout Session
  // creation. allowed_payment_method_types keeps the card + ACH allowlist as a
  // filter on dynamically eligible methods.
  const params: Stripe.Checkout.SessionCreateParams = {
    mode,
    allowed_payment_method_types: ["card", "us_bank_account"],
    line_items: lineItems,
    success_url: `${baseUrl}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${baseUrl}/checkout/cancel`,
    shipping_address_collection: { allowed_countries: ["US"] },
    phone_number_collection: { enabled: true },
    billing_address_collection: "required",
    custom_fields: [
      {
        key: "company_name",
        label: { type: "custom", custom: "Company name" },
        type: "text",
        optional: true,
      },
    ],
    metadata,
    ...(typeof body.email === "string" && body.email.includes("@")
      ? { customer_email: body.email.trim() }
      : {}),
  };

  if (mode === "payment") {
    params.customer_creation = "always";
    params.payment_intent_data = { metadata };
  } else {
    params.subscription_data = { metadata };
  }

  try {
    const session = await stripe.checkout.sessions.create(params);
    if (!session.url) {
      return { ok: false, status: 502, error: "Stripe did not return a checkout URL." };
    }
    return { ok: true, url: session.url, id: session.id };
  } catch (error) {
    console.error("stripe checkout session failed", error);
    return {
      ok: false,
      status: 502,
      error: error instanceof Error ? error.message : "Unable to start checkout.",
    };
  }
}
