import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { POST as checkoutPost, GET as checkoutGet } from "../app/api/checkout/route";
import { POST as stripeCheckoutPost, GET as stripeCheckoutGet } from "../app/api/stripe/checkout/route";
import { createCheckoutSession } from "../lib/checkout";
import {
  DIRECT_CHECKOUT_PAUSED_MESSAGE,
  isDirectCheckoutEnabled,
} from "../lib/direct-checkout";
import { MIN_BUNDLES_PER_SKU } from "../lib/pricing";
import {
  buildCustomerQuoteConfirmationEmail,
  parseReceivingAccess,
} from "../lib/wire-quote";

const ORIGINAL_FLAG = process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;

afterEach(() => {
  if (ORIGINAL_FLAG === undefined) {
    delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
  } else {
    process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = ORIGINAL_FLAG;
  }
});

function checkoutRequest(path: string) {
  return new NextRequest(`http://localhost${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      mode: "payment",
      items: [{ sku: "BW-SL-11GV-12F-62", quantity: MIN_BUNDLES_PER_SKU }],
    }),
  });
}

describe("direct checkout feature flag", () => {
  it("defaults off unless NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED is exactly true", () => {
    delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    assert.equal(isDirectCheckoutEnabled(), false);
    process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = "false";
    assert.equal(isDirectCheckoutEnabled(), false);
    process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = "TRUE";
    assert.equal(isDirectCheckoutEnabled(), false);
    process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = "true";
    assert.equal(isDirectCheckoutEnabled(), true);
  });

  it("pauses createCheckoutSession with HTTP 503 by default", async () => {
    delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    const result = await createCheckoutSession({
      items: [{ sku: "BW-SL-11GV-12F-62", quantity: MIN_BUNDLES_PER_SKU }],
    });
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.status, 503);
      assert.equal(result.error, DIRECT_CHECKOUT_PAUSED_MESSAGE);
    }
  });

  it("returns 503 from /api/checkout and /api/stripe/checkout when the flag is off", async () => {
    delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;

    const alias = await checkoutPost(checkoutRequest("/api/checkout"));
    const aliasBody = await alias.json();
    assert.equal(alias.status, 503);
    assert.equal(aliasBody.ok, false);
    assert.equal(aliasBody.error, DIRECT_CHECKOUT_PAUSED_MESSAGE);

    const stripe = await stripeCheckoutPost(checkoutRequest("/api/stripe/checkout"));
    const stripeBody = await stripe.json();
    assert.equal(stripe.status, 503);
    assert.equal(stripeBody.ok, false);
    assert.equal(stripeBody.error, DIRECT_CHECKOUT_PAUSED_MESSAGE);

    const aliasGet = await checkoutGet();
    const stripeGet = await stripeCheckoutGet();
    assert.equal((await aliasGet.json()).directCheckoutEnabled, false);
    assert.equal((await stripeGet.json()).directCheckoutEnabled, false);
  });

  it("re-enables checkout session creation when the flag is true", async () => {
    process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = "true";
    const result = await createCheckoutSession({
      items: [{ sku: "BW-SL-11GV-12F-62", quantity: MIN_BUNDLES_PER_SKU }],
    });
    if (!result.ok) {
      assert.notEqual(result.error, DIRECT_CHECKOUT_PAUSED_MESSAGE);
    }

    const stripe = await stripeCheckoutPost(checkoutRequest("/api/stripe/checkout"));
    const stripeBody = await stripe.json();
    assert.notEqual(stripeBody.error, DIRECT_CHECKOUT_PAUSED_MESSAGE);

    const alias = await checkoutPost(checkoutRequest("/api/checkout"));
    const aliasBody = await alias.json();
    assert.notEqual(aliasBody.error, DIRECT_CHECKOUT_PAUSED_MESSAGE);

    const stripeGet = await stripeCheckoutGet();
    assert.equal((await stripeGet.json()).directCheckoutEnabled, true);
  });

  it("keeps webhook, portal, and purchase-order checkout code in place", () => {
    const webhook = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
    const portal = readFileSync(new URL("../app/api/stripe/portal/route.ts", import.meta.url), "utf8");
    const checkout = readFileSync(new URL("../lib/checkout.ts", import.meta.url), "utf8");
    const fulfillment = readFileSync(new URL("../lib/checkout-fulfillment.ts", import.meta.url), "utf8");
    assert.match(webhook, /handleCheckoutWebhookSession/);
    assert.match(portal, /billingPortal\.sessions\.create/);
    assert.match(checkout, /allowed_payment_method_types:\s*\["card", "us_bank_account"\]/);
    assert.match(fulfillment, /createPurchaseOrderFromCheckoutSession/);
    assert.doesNotMatch(webhook, /isDirectCheckoutEnabled/);
    assert.doesNotMatch(portal, /isDirectCheckoutEnabled/);
  });
});

describe("freight-included quote confirmation", () => {
  it("parses commercial dock and liftgate receiving choices", () => {
    assert.equal(parseReceivingAccess("commercial_dock"), "commercial_dock");
    assert.equal(parseReceivingAccess("Liftgate"), "liftgate");
    assert.equal(parseReceivingAccess("unknown"), null);
  });

  it("builds a branded customer confirmation without internal contacts or cost language", () => {
    const email = buildCustomerQuoteConfirmationEmail({
      customerName: "Alex Rivera",
      company: "Rivera Recycling",
      zip: "39401",
      receiving: "liftgate",
      summary: "5 x BW-SL-11GV-12F-62",
      fulfillment: "one_time",
      orderId: "quote_123",
    });
    assert.match(email.subject, /Bandit Wire/);
    assert.match(email.text, /LTL freight/);
    assert.match(email.text, /39401/);
    assert.match(email.text, /Liftgate needed/);
    assert.match(email.text, /never overpay on shipping/);
    assert.match(email.text, /Fulfillment: One-time/);
    assert.doesNotMatch(email.text, /Fulfillment: one_time/);
    assert.doesNotMatch(email.text, /jason@oodaloli\.com|wholesale|margin|\/lb/i);
  });
});
