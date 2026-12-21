import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  customerDeliveredTotalCents,
  customerFacingTextLeaks,
  ensureSalesOrderIdentity,
  generateSalesOrderToken,
  recordVendorQuote,
  resetOrderOpsStoreForTests,
  signSalesOrder,
  toCustomerSalesOrderView,
  upsertOpsFromQuote,
  vendorDeliveredCostCents,
} from "../lib/order-to-cash";
import {
  buildCustomerDeliveredQuoteEmail,
  buildDeliveredConfirmationEmail,
  buildShippedUpdateEmail,
  buildVendorFreightRequestDraft,
} from "../lib/order-to-cash-emails";
import { wrapEmailHtml, productImageForWireItems, BANDIT_EMAIL_LOGO_URL } from "../lib/email";
import { buildCustomerQuoteConfirmationEmail } from "../lib/wire-quote";
import { generateSalesOrderPdf } from "../lib/sales-order-pdf";

beforeEach(() => {
  resetOrderOpsStoreForTests();
});

async function seedQuotedOrder() {
  const order = await upsertOpsFromQuote({
    orderId: "11111111-1111-1111-1111-111111111111",
    customer_name: "Alex Rivera",
    company: "Rivera Recycling",
    email: "alex@rivera.example",
    delivery_address: "100 Mill Rd",
    delivery_city: "Tulsa",
    delivery_state: "OK",
    delivery_zip: "74103",
    receiving_access: "liftgate",
    customer_notes: "Call before delivery",
    items: [
      {
        product_id: "1414GV250",
        product_name: "Single-loop bale ties",
        gauge: "14",
        length_ft: 14,
        package_label: "250 ties / bundle",
        quantity: 10,
      },
    ],
  });
  await recordVendorQuote(order.id, {
    vendor_delivered_cost_cents: 75000,
    target_margin_pct: 25,
  });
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

describe("25% markup calculation", () => {
  it("computes customer delivered total as vendor delivered cost / 0.75", () => {
    assert.equal(customerDeliveredTotalCents(75000, 25), 100000);
    assert.equal(customerDeliveredTotalCents(10000, 25), Math.round(10000 / 0.75));
  });

  it("adds wire and freight when a single delivered total is omitted", () => {
    assert.equal(vendorDeliveredCostCents({ vendor_wire_cost_cents: 50000, vendor_freight_cost_cents: 12000 }), 62000);
    assert.equal(vendorDeliveredCostCents({ vendor_delivered_cost_cents: 64000, vendor_wire_cost_cents: 1 }), 64000);
  });
});

describe("Sales Order token and status transitions", () => {
  it("issues a secure token and signs into sales_order_signed", async () => {
    const order = await seedQuotedOrder();
    assert.ok(order.sales_order_token);
    assert.ok(order.sales_order_token!.length >= 32);
    assert.match(order.sales_order_number || "", /^SO-\d{4}-\d{4}$/);
    const signed = await signSalesOrder(order.sales_order_token!, {
      name: "Alex Rivera",
      title: "Plant Manager",
      agreed: true,
      ip: "203.0.113.10",
    });
    assert.equal(signed.ops_status, "sales_order_signed");
    assert.equal(signed.sales_order_signed_by_name, "Alex Rivera");
    const view = toCustomerSalesOrderView(signed);
    assert.equal(view.signed, true);
    assert.equal(customerFacingTextLeaks(JSON.stringify(view)), false);
  });

  it("rejects a signature without the authorization checkbox", async () => {
    const order = await seedQuotedOrder();
    await assert.rejects(
      () => signSalesOrder(order.sales_order_token!, { name: "Alex", title: "Buyer", agreed: false }),
      /agree and authorize/
    );
  });

  it("generates unguessable tokens", () => {
    const a = generateSalesOrderToken();
    const b = generateSalesOrderToken();
    assert.notEqual(a, b);
    assert.doesNotMatch(a, /[^A-Za-z0-9_-]/);
  });
});

describe("customer-facing privacy", () => {
  it("keeps quote confirmation, Sales Order emails, PDFs, and pages free of internal leaks", async () => {
    const confirmation = buildCustomerQuoteConfirmationEmail({
      customerName: "Alex Rivera",
      company: "Rivera Recycling",
      zip: "74103",
      receiving: "liftgate",
      summary: "10 x 1414GV250",
      fulfillment: "one_time",
      orderId: "quote_123",
    });
    const confirmationHtml = wrapEmailHtml("Quote request received", confirmation.htmlBody, {
      items: [{ sku: "1414GV250", name: "Single-loop bale ties" }],
      cards: confirmation.cards,
    });

    const order = await seedQuotedOrder();
    const quoteEmail = buildCustomerDeliveredQuoteEmail(order);
    const shipped = buildShippedUpdateEmail({
      ...order,
      carrier_name: "XPO",
      pro_bol_number: "PRO123",
      estimated_delivery_date: "2026-12-24",
    });
    const delivered = buildDeliveredConfirmationEmail({
      ...order,
      delivered_at: "2026-12-24T15:00:00.000Z",
      carrier_name: "XPO",
      pro_bol_number: "PRO123",
    });
    const pdf = Buffer.from(await generateSalesOrderPdf(order)).toString("latin1");
    const view = JSON.stringify(toCustomerSalesOrderView(order));

    for (const payload of [
      confirmation.text,
      confirmationHtml,
      quoteEmail.text,
      quoteEmail.html,
      shipped.text,
      shipped.html,
      delivered.text,
      delivered.html,
      pdf,
      view,
    ]) {
      assert.equal(customerFacingTextLeaks(payload), false, payload.slice(0, 180));
      assert.doesNotMatch(payload, /oodaloli|American Baling|Amanda@americanbaling|Hattiesburg/i);
      assert.doesNotMatch(payload, /wholesale|vendor_delivered|25%\s*margin/i);
    }

    assert.match(quoteEmail.html, /apple-icon\.png/);
    assert.match(quoteEmail.html, /single-loop-wire-bundle\.png/);
    assert.equal(quoteEmail.from, "Bandit Wire Orders <orders@banditwire.com>");
    assert.equal(quoteEmail.replyTo, "jason@banditwire.com");
  });

  it("uses the stump/box image for horizontal auto-tie wire and the hero fallback otherwise", () => {
    assert.match(productImageForWireItems([{ sku: "BA-10-1800" }]).src, /wire-pallet-stump-shipping/);
    assert.match(productImageForWireItems([{ name: "mystery freight" }]).src, /hero-baler-wire-editorial/);
    const html = wrapEmailHtml("Hello", "<p>Body</p>");
    assert.match(html, new RegExp(BANDIT_EMAIL_LOGO_URL.replace(/\./g, "\\.")));
    assert.doesNotMatch(html, /Hattiesburg/);
  });

  it("lets the vendor freight draft name the vendor contact without putting that draft on customer surfaces", async () => {
    const order = await seedQuotedOrder();
    const draft = buildVendorFreightRequestDraft(order);
    assert.match(draft.text, /Amanda/);
    assert.match(draft.html, /apple-icon\.png/);
    assert.doesNotMatch(draft.html, /Hattiesburg/);
  });
});
