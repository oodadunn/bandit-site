import assert from "node:assert/strict";
import { describe, it, beforeEach } from "node:test";
import {
  customerDeliveredTotalCents,
  customerFacingTextLeaks,
  ensureSalesOrderIdentity,
  generateSalesOrderToken,
  recordVendorQuote,
  persistAttioDealId,
  resetOrderOpsStoreForTests,
  signSalesOrder,
  toCustomerSalesOrderView,
  upsertOpsFromQuote,
  vendorDeliveredCostCents,
  getOpsOrder,
} from "../lib/order-to-cash";
import {
  buildCustomerDeliveredQuoteEmail,
  buildCustomerSalesOrderSignedEmail,
  buildDeliveredConfirmationEmail,
  buildInternalSalesOrderSignedEmail,
  buildShippedUpdateEmail,
  buildVendorFreightRequestDraft,
  setOrderToCashSendEmailForTests,
} from "../lib/order-to-cash-emails";
import { wrapEmailHtml, productImageForWireItems, BANDIT_EMAIL_LOGO_URL } from "../lib/email";
import { buildCustomerQuoteConfirmationEmail, formatQuoteCadenceLabel } from "../lib/wire-quote";
import { generateSalesOrderPdf } from "../lib/sales-order-pdf";

beforeEach(() => {
  resetOrderOpsStoreForTests();
  setOrderToCashSendEmailForTests(null);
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
    customer_notes: "Call before delivery\nReceiving: Liftgate needed",
    items: [
      {
        product_id: "BW-SL-14GV-14F-250",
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

  it("sends signed-order emails once and keeps the signature if email fails", async () => {
    const sent: Array<{ to: string | string[]; subject: string; tags?: string[] }> = [];
    setOrderToCashSendEmailForTests(async (payload) => {
      sent.push({ to: payload.to, subject: payload.subject, tags: payload.tags });
      return { ok: true, transport: "log" };
    });

    const order = await seedQuotedOrder();
    const signed = await signSalesOrder(order.sales_order_token!, {
      name: "Alex Rivera",
      title: "Plant Manager",
      agreed: true,
      ip: "203.0.113.10",
    });
    assert.equal(signed.ops_status, "sales_order_signed");
    assert.equal(sent.length, 2);
    assert.equal(sent[0]?.tags?.[0], "sales-order-signed-internal");
    assert.equal(sent[1]?.tags?.[0], "sales-order-signed-customer");
    assert.equal(sent[1]?.to, "alex@rivera.example");

    const resigned = await signSalesOrder(order.sales_order_token!, {
      name: "Alex Rivera",
      title: "Plant Manager",
      agreed: true,
      ip: "203.0.113.10",
    });
    assert.equal(resigned.sales_order_signed_at, signed.sales_order_signed_at);
    assert.equal(sent.length, 2);

    resetOrderOpsStoreForTests();
    setOrderToCashSendEmailForTests(async () => {
      throw new Error("Resend unavailable");
    });
    const retryOrder = await seedQuotedOrder();
    const signedDespiteEmailFailure = await signSalesOrder(retryOrder.sales_order_token!, {
      name: "Alex Rivera",
      title: "Plant Manager",
      agreed: true,
      ip: "198.51.100.20",
    });
    assert.equal(signedDespiteEmailFailure.ops_status, "sales_order_signed");
    assert.equal(signedDespiteEmailFailure.sales_order_signed_by_name, "Alex Rivera");
  });

  it("rejects a signature without the authorization checkbox", async () => {
    const order = await seedQuotedOrder();
    await assert.rejects(
      () => signSalesOrder(order.sales_order_token!, { name: "Alex", title: "Buyer", agreed: false }),
      /agree to the Commercial Terms/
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
      summary: "10 x BW-SL-14GV-14F-250",
      fulfillment: "one_time",
      orderId: "quote_123",
    });
    const confirmationHtml = wrapEmailHtml("Quote request received", confirmation.htmlBody, {
      items: [{ sku: "BW-SL-14GV-14F-250", name: "Single-loop bale ties" }],
      cards: confirmation.cards,
    });

    const order = await seedQuotedOrder();
    const quoteEmail = buildCustomerDeliveredQuoteEmail(order);
    const signedOrder = {
      ...order,
      sales_order_signed_by_name: "Alex Rivera",
      sales_order_signed_by_title: "Plant Manager",
      sales_order_signed_at: "2026-12-22T17:08:00.000Z",
      sales_order_signature_ip: "203.0.113.10",
      ops_status: "sales_order_signed" as const,
    };
    const signedCustomerEmail = buildCustomerSalesOrderSignedEmail(signedOrder);
    const shipped = buildShippedUpdateEmail({
      ...order,
      carrier_name: "XPO",
      pro_bol_number: "PRO123",
      tracking_url: "https://example.com/track/PRO123",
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
      signedCustomerEmail.text,
      signedCustomerEmail.html,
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
      assert.doesNotMatch(payload, /601-447-7987/);
    }

    assert.match(quoteEmail.html, /apple-icon\.png/);
    assert.match(quoteEmail.html, /single-loop-bundle-on-pallet\.jpg/);
    assert.equal(quoteEmail.from, "Bandit Wire Orders <orders@banditwire.com>");
    assert.equal(quoteEmail.replyTo, "jason@banditwire.com");
    assert.match(signedCustomerEmail.html, /apple-icon\.png/);
    assert.match(signedCustomerEmail.html, /single-loop-full-pallet-warehouse\.jpg/);
    assert.equal(signedCustomerEmail.from, "Bandit Wire Orders <orders@banditwire.com>");
    assert.equal(signedCustomerEmail.replyTo, "jason@banditwire.com");
    assert.match(signedCustomerEmail.text, /\/api\/orders\/so\/.+\/pdf/);
    assert.equal(customerFacingTextLeaks(signedCustomerEmail.text), false);
    assert.equal(customerFacingTextLeaks(signedCustomerEmail.html), false);
  });

  it("builds a branded internal signed-order alert with signature and admin links", async () => {
    const order = await seedQuotedOrder();
    const signed = await signSalesOrder(order.sales_order_token!, {
      name: "Alex Rivera",
      title: "Plant Manager",
      agreed: true,
      ip: "203.0.113.10",
    });
    const internal = buildInternalSalesOrderSignedEmail(signed);
    assert.match(internal.subject, new RegExp(signed.sales_order_number || "SO-"));
    assert.match(internal.text, /Alex Rivera/);
    assert.match(internal.text, /Rivera Recycling/);
    assert.match(internal.text, /alex@rivera\.example/);
    assert.match(internal.text, /74103/);
    assert.match(internal.text, /Plant Manager/);
    assert.match(internal.text, /203\.0\.113\.10/);
    assert.match(internal.text, /America\/Chicago|CST|CDT|CT/);
    assert.match(internal.text, /UTC/);
    assert.match(internal.text, /\/admin\/orders/);
    assert.match(internal.text, /\/api\/orders\/so\/.+\/pdf/);
    assert.match(internal.html, /apple-icon\.png/);
    assert.match(internal.html, /single-loop-full-pallet-warehouse\.jpg/);
    assert.match(internal.html, /Open Order-to-Cash/);
  });

  it("formats customer quote fulfillment and cadence labels instead of snake_case", () => {
    assert.equal(formatQuoteCadenceLabel("one_time"), "One-time");
    assert.equal(formatQuoteCadenceLabel("bi_weekly"), "Bi-weekly");
    assert.equal(formatQuoteCadenceLabel("monthly"), "Monthly");
    assert.equal(formatQuoteCadenceLabel("quarterly"), "Quarterly");
    const confirmation = buildCustomerQuoteConfirmationEmail({
      customerName: "Alex Rivera",
      company: "Rivera Recycling",
      zip: "74103",
      receiving: "liftgate",
      summary: "10 x BW-SL-14GV-14F-250",
      fulfillment: "one_time",
      cadence: "bi_weekly",
      orderId: "quote_123",
    });
    assert.match(confirmation.text, /Fulfillment: One-time/);
    assert.match(confirmation.text, /Cadence: Bi-weekly/);
    assert.doesNotMatch(confirmation.text, /one_time|bi_weekly/);
    assert.equal(confirmation.cards[0]?.rows.find((row) => row.label === "Fulfillment")?.value, "One-time");
    assert.equal(confirmation.cards[0]?.rows.find((row) => row.label === "Cadence")?.value, "Bi-weekly");
  });

  it("uses the stump/box image for horizontal auto-tie wire and the hero fallback otherwise", () => {
    assert.match(productImageForWireItems([{ sku: "BW-ST-10BA-1800" }]).src, /wire-pallet-stump-shipping/);
    assert.match(productImageForWireItems([{ sku: "BW-BX-12BA-100" }]).src, /wire-pallet-stump-shipping/);
    assert.match(productImageForWireItems([{ name: "mystery freight" }]).src, /hero-baler-wire-editorial\.jpg/);
    const html = wrapEmailHtml("Hello", "<p>Body</p>");
    assert.match(html, new RegExp(BANDIT_EMAIL_LOGO_URL.replace(/\./g, "\\.")));
    assert.doesNotMatch(html, /Hattiesburg/);
  });

  it("lets the vendor freight draft name the vendor contact without putting that draft on customer surfaces", async () => {
    const order = await seedQuotedOrder();
    const named = buildVendorFreightRequestDraft(order, { contact_name: "Kennedy Rogers" });
    const blank = buildVendorFreightRequestDraft(order, { contact_name: "" });
    assert.match(named.text, /Hello Kennedy,/);
    assert.match(blank.text, /Hello team,/);
    assert.doesNotMatch(named.text, /Hello Amanda/);
    assert.match(named.text, /LTL freight cost to the destination ZIP/);
    assert.match(named.text, /Lead time \/ estimated ship window/);
    assert.doesNotMatch(named.text, /wire \+ freight|delivered pricing/i);
    assert.match(named.text, /Receiving: Liftgate needed/);
    assert.doesNotMatch(named.text, /Receiving notes: Receiving: Liftgate needed/);
    assert.match(named.html, /apple-icon\.png/);
    assert.match(named.html, /single-loop-full-pallet-warehouse\.jpg/);
    assert.doesNotMatch(named.html, /Hattiesburg/);
    assert.doesNotMatch(named.html, /oodaloli/);
    const quoteUrl = "https://www.banditwire.com/vendor-rfq/" + "a".repeat(64);
    const linked = buildVendorFreightRequestDraft(order, { contact_name: "Kennedy Rogers" }, quoteUrl);
    assert.match(linked.text, /Submit Freight Quote Online/);
    assert.match(linked.html, /Submit Freight Quote Online/);
    assert.match(linked.text, /vendor-rfq/);
    assert.match(linked.text, /reply to this email if you prefer/i);
  });

  it("persists attio_deal_id on the ops order without exposing it on the customer sales-order view", async () => {
    const order = await seedQuotedOrder();
    await persistAttioDealId(order.id, "deal_abc123");
    const stored = await getOpsOrder(order.id);
    assert.equal(stored?.attio_deal_id, "deal_abc123");
    const view = toCustomerSalesOrderView(stored!);
    assert.equal("attio_deal_id" in view, false);
  });
});
