import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, beforeEach } from "node:test";
import {
  ensureSalesOrderIdentity,
  recordVendorQuote,
  resetOrderOpsStoreForTests,
  signSalesOrder,
  toCustomerSalesOrderView,
  upsertOpsFromQuote,
} from "../lib/order-to-cash";
import { generateSalesOrderPdf } from "../lib/sales-order-pdf";
import { getStripePublishableKey } from "../lib/stripe";

const SALES_ORDER_CLIENT = readFileSync(new URL("../app/orders/so/[token]/SalesOrderClient.tsx", import.meta.url), "utf8");
const SALES_ORDER_PDF = readFileSync(new URL("../lib/sales-order-pdf.ts", import.meta.url), "utf8");
const WEBHOOK = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
const STRIPE_LIB = readFileSync(new URL("../lib/sales-order-stripe.ts", import.meta.url), "utf8");
const ENV_EXAMPLE = readFileSync(new URL("../.env.example", import.meta.url), "utf8");

beforeEach(() => {
  resetOrderOpsStoreForTests();
});

async function seedQuotedOrder() {
  const order = await upsertOpsFromQuote({
    orderId: "55555555-5555-5555-5555-555555555555",
    customer_name: "Alex Rivera",
    company: "Rivera Recycling",
    email: "alex@rivera.example",
    delivery_address: "100 Mill Rd",
    delivery_city: "Tulsa",
    delivery_state: "OK",
    delivery_zip: "74103",
    items: [{ product_id: "BW-SL-14GV-14F-250", product_name: "Single-loop bale ties", quantity: 10 }],
  });
  await recordVendorQuote(order.id, { vendor_delivered_cost_cents: 75000, target_margin_pct: 25 });
  return ensureSalesOrderIdentity((await upsertOpsFromQuote({
    orderId: order.id,
    customer_name: order.customer_name!,
    company: order.company!,
    email: order.email!,
    delivery_address: order.delivery_address!,
    delivery_city: order.delivery_city!,
    delivery_state: order.delivery_state!,
    delivery_zip: order.delivery_zip!,
    items: order.items,
  })));
}

describe("Sales Order checkout page", () => {
  it("puts the raccoon logo, e-sign, payment, and account setup on one page", () => {
    assert.match(SALES_ORDER_CLIENT, /SALES_ORDER_LOGO_SRC/);
    assert.match(readFileSync(new URL("../lib/sales-order-brand.ts", import.meta.url), "utf8"), /\/bandit-circle\.png/);
    assert.match(SALES_ORDER_CLIENT, /BANDIT WIRE LLC|Bandit Wire LLC/);
    assert.match(SALES_ORDER_CLIENT, /Electronic Signature &amp; Acceptance/);
    assert.match(SALES_ORDER_CLIENT, /PaymentElement/);
    assert.match(SALES_ORDER_CLIENT, /Payment Method/);
    assert.match(SALES_ORDER_CLIENT, /Accept Sales Order & Pay/);
    assert.match(SALES_ORDER_CLIENT, /Create my Bandit Wire account for/);
    assert.match(SALES_ORDER_CLIENT, /Signer title \(optional\)/);
    assert.match(SALES_ORDER_CLIENT, /I accept Sales Order/);
    assert.doesNotMatch(SALES_ORDER_CLIENT, /jason@oodaloli\.com|Hattiesburg|601-447-7987/);
    assert.doesNotMatch(SALES_ORDER_CLIENT, /routing number|account number/i);
    assert.doesNotMatch(SALES_ORDER_CLIENT, /<input[^>]*(card|cvc|cvv|iban)/i);
  });

  it("embeds the raccoon logo in the Sales Order PDF and keeps brand-safe contact copy", async () => {
    assert.match(SALES_ORDER_PDF, /embedBanditPdfLogo/);
    assert.doesNotMatch(SALES_ORDER_PDF, /readFile|SALES_ORDER_LOGO_FILE|process\.cwd/);
    const order = await seedQuotedOrder();
    const pdf = Buffer.from(await generateSalesOrderPdf(order)).toString("latin1");
    assert.match(pdf, /\/Image|\/XObject/);
    assert.doesNotMatch(pdf, /jason@oodaloli\.com|Hattiesburg|601-447-7987/);
  });

  it("allows an optional signer title", async () => {
    const order = await seedQuotedOrder();
    const signed = await signSalesOrder(order.sales_order_token!, {
      name: "Alex Rivera",
      title: "",
      agreed: true,
      ip: "203.0.113.10",
    });
    assert.equal(signed.sales_order_signed_by_name, "Alex Rivera");
    assert.equal(signed.sales_order_signed_by_title, null);
    const view = toCustomerSalesOrderView(signed);
    assert.equal(view.signed, true);
    assert.equal(view.payment_required, true);
  });

  it("creates PaymentIntents with card and ACH metadata and never accepts raw bank details", () => {
    assert.match(STRIPE_LIB, /allowed_payment_method_types: \["card", "us_bank_account"\]/);
    assert.match(STRIPE_LIB, /automatic_payment_methods: \{ enabled: true \}/);
    assert.match(STRIPE_LIB, /wire_order_id/);
    assert.match(STRIPE_LIB, /sales_order_number/);
    assert.match(WEBHOOK, /payment_intent\.succeeded/);
    assert.match(WEBHOOK, /payment_intent\.processing/);
    assert.match(ENV_EXAMPLE, /NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY/);
    assert.equal(getStripePublishableKey(), process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim() || null);
  });
});
