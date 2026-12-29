import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import {
  ensureSalesOrderIdentity,
  getOpsOrder,
  listOpsOrderActivity,
  listOpsOrders,
  recordVendorQuote,
  resetOrderOpsStoreForTests,
  reviseSalesOrder,
  setOpsOrderArchived,
  signSalesOrder,
  summarizeOpsOrders,
  updateOpsOrder,
  upsertOpsFromQuote,
} from "../lib/order-to-cash";
import { buildShippedUpdateEmail } from "../lib/order-to-cash-emails";
import { generatePurchaseOrderPdf } from "../lib/po-pdf";
import { createPurchaseOrder, resetPurchaseOrderStoreForTests } from "../lib/purchase-orders";
import {
  ensureVendorTrackingToken,
  loadPublicVendorTracking,
  submitPublicVendorTracking,
} from "../lib/vendor-tracking-link";

const MIGRATION = readFileSync(new URL("../supabase/migrations/20261223_vendor_tracking_revise_archive.sql", import.meta.url), "utf8");
const PO_NOTIFY = readFileSync(new URL("../lib/po-notify.ts", import.meta.url), "utf8");
const PO_PDF = readFileSync(new URL("../lib/po-pdf.ts", import.meta.url), "utf8");
const ACCOUNT_ORDERS = readFileSync(new URL("../app/account/orders/page.tsx", import.meta.url), "utf8");
const ORDERS_CLIENT = readFileSync(new URL("../app/admin/(portal)/orders/OrdersClient.tsx", import.meta.url), "utf8");

beforeEach(() => {
  resetOrderOpsStoreForTests();
  resetPurchaseOrderStoreForTests();
});

async function seedSignedOrder() {
  const order = await upsertOpsFromQuote({
    orderId: "66666666-6666-6666-6666-666666666666",
    customer_name: "Alex Rivera",
    company: "Rivera Recycling",
    email: "alex@rivera.example",
    delivery_address: "100 Mill Rd",
    delivery_city: "Tulsa",
    delivery_state: "OK",
    delivery_zip: "74103",
    items: [{ product_id: "BW-SL-14GV-14F-250", product_name: "Single-loop bale ties", quantity: 10 }],
  });
  await recordVendorQuote(order.id, {
    vendor_wire_cost_cents: 45000,
    vendor_freight_cost_cents: 16820,
    target_margin_pct: 25,
  });
  const identified = await ensureSalesOrderIdentity((await getOpsOrder(order.id))!);
  return signSalesOrder(identified.sales_order_token!, {
    name: "Alex Rivera",
    title: "Buyer",
    agreed: true,
    ip: "203.0.113.10",
    notify: false,
  });
}

describe("pre-test order-to-cash improvements", () => {
  it("adds tracking, archive, and activity schema additively", () => {
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS tracking_url/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS vendor_tracking_token/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS archived_at/);
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS wire_order_activity/);
    assert.doesNotMatch(MIGRATION, /DROP COLUMN|DROP TABLE/i);
  });

  it("brands the vendor PO email and PDF and includes a tracking CTA", async () => {
    assert.match(PO_NOTIFY, /Submit tracking/);
    assert.match(PO_NOTIFY, /vendor-tracking|ensureVendorTrackingToken/);
    assert.match(PO_PDF, /embedBanditPdfLogo/);
    assert.doesNotMatch(PO_PDF, /readFile|SALES_ORDER_LOGO_FILE|process\.cwd/);
    assert.match(PO_PDF, /857-422-6348|BRAND\.phoneDisplay/);
    const created = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 10 }],
      ship_to: { city: "Tulsa", state: "OK", postal_code: "74103" },
    });
    const pdf = Buffer.from(await generatePurchaseOrderPdf(created.order)).toString("latin1");
    assert.match(pdf, /\/Image|\/XObject/);
    assert.doesNotMatch(pdf, /Hattiesburg|Woodland Hills|jason@oodaloli\.com|601-447-7987/);
  });

  it("lets a vendor submit tracking through a no-login token and emails the customer", async () => {
    const signed = await seedSignedOrder();
    const withToken = await ensureVendorTrackingToken(signed.id);
    assert.ok(withToken.vendor_tracking_token);
    const view = await loadPublicVendorTracking(withToken.vendor_tracking_token!);
    assert.ok(view);
    assert.equal(JSON.stringify(view).includes("alex@rivera.example"), false);
    assert.equal(JSON.stringify(view).includes("82427"), false);
    const submitted = await submitPublicVendorTracking(withToken.vendor_tracking_token!, {
      carrier_name: "XPO",
      pro_bol_number: "PRO123",
      tracking_url: "https://example.com/track/PRO123",
      ship_date: "2026-12-23",
    });
    assert.equal(submitted.ok, true);
    const updated = await getOpsOrder(signed.id);
    assert.equal(updated?.carrier_name, "XPO");
    assert.equal(updated?.pro_bol_number, "PRO123");
    assert.equal(updated?.ops_status, "in_transit");
    const activity = await listOpsOrderActivity(signed.id);
    assert.equal(activity.some((row) => row.action === "vendor_tracking_submitted"), true);
  });

  it("builds a branded shipped email with tracking link and product image", async () => {
    const signed = await seedSignedOrder();
    const shipped = buildShippedUpdateEmail({
      ...signed,
      carrier_name: "XPO",
      pro_bol_number: "PRO123",
      tracking_url: "https://example.com/track/PRO123",
      pickup_date: "2026-12-23",
    });
    assert.match(shipped.html, /apple-icon\.png|bandit-circle\.png/);
    assert.match(shipped.html, /single-loop-bundle-on-pallet\.jpg/);
    assert.match(shipped.html, /https:\/\/example.com\/track\/PRO123/);
    assert.match(shipped.text, /XPO/);
    assert.match(shipped.text, /PRO123/);
    assert.doesNotMatch(shipped.html + shipped.text, /Hattiesburg|jason@oodaloli\.com|601-447-7987/);
  });

  it("voids an unpaid signed Sales Order and archives test orders out of KPIs", async () => {
    const signed = await seedSignedOrder();
    const revised = await reviseSalesOrder(signed.id, "Buyer changed quantity");
    assert.equal(revised.sales_order_signed_at, null);
    assert.equal(revised.ops_status, "vendor_quoted");
    const activity = await listOpsOrderActivity(signed.id);
    assert.equal(activity.some((row) => row.action === "sales_order_revised"), true);

    await updateOpsOrder(signed.id, { paid_at: new Date().toISOString(), ops_status: "paid" });
    await assert.rejects(() => reviseSalesOrder(signed.id), /already paid/);

    const archived = await setOpsOrderArchived(signed.id, true);
    assert.ok(archived.archived_at);
    assert.equal((await listOpsOrders()).some((order) => order.id === signed.id), false);
    assert.equal((await listOpsOrders(null, { archived: "only" })).some((order) => order.id === signed.id), true);
    const summary = summarizeOpsOrders(await listOpsOrders(null, { archived: "include" }));
    assert.equal(summary.inTransit, 0);
  });

  it("shows shipment timeline fields on account orders and admin revise/archive actions", () => {
    assert.match(ACCOUNT_ORDERS, /Track this shipment/);
    assert.match(ACCOUNT_ORDERS, /timelineSteps/);
    assert.match(ORDERS_CLIENT, /Revise \/ Void & Re-issue/);
    assert.match(ORDERS_CLIENT, /Show archived/);
    assert.match(ORDERS_CLIENT, /Copy vendor tracking link/);
    assert.doesNotMatch(ORDERS_CLIENT, /window\.(confirm|alert|prompt)\s*\(/);
  });
});
