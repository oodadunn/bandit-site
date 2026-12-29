import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { resetOrderOpsStoreForTests, upsertOpsFromQuote } from "../lib/order-to-cash";
import { vendorGreeting, distinctVendorDeliveryNotes, buildVendorFreightRequestDraft } from "../lib/order-to-cash-emails";
import {
  resetVendorRfqStoreForTests,
  rfqLandedCostCents,
  rfqMarginView,
  saveVendorRfqQuote,
  selectVendorRfqWinner,
  upsertVendorRfq,
  listVendorRfqViews,
} from "../lib/vendor-rfqs";

const LEADS_ROUTE = readFileSync(new URL("../app/api/admin/leads/route.ts", import.meta.url), "utf8");
const MIGRATION = readFileSync(new URL("../supabase/migrations/20261222_multi_vendor_rfqs.sql", import.meta.url), "utf8");
const ORDERS_CLIENT = readFileSync(new URL("../app/admin/(portal)/orders/OrdersClient.tsx", import.meta.url), "utf8");
const ORDER_ROUTE = readFileSync(new URL("../app/api/admin/orders/[id]/route.ts", import.meta.url), "utf8");

beforeEach(() => {
  resetOrderOpsStoreForTests();
  resetVendorRfqStoreForTests();
});

describe("vendor freight greeting and notes", () => {
  it("greets by first name and falls back to Hello team", () => {
    assert.equal(vendorGreeting("Kennedy Rogers"), "Hello Kennedy,");
    assert.equal(vendorGreeting("Amanda"), "Hello Amanda,");
    assert.equal(vendorGreeting("  "), "Hello team,");
    assert.equal(vendorGreeting(null), "Hello team,");
  });

  it("drops a duplicated receiving line from delivery notes", async () => {
    const order = await upsertOpsFromQuote({
      orderId: "22222222-2222-2222-2222-222222222222",
      customer_name: "Alex Rivera",
      company: "Rivera Recycling",
      email: "alex@rivera.example",
      delivery_address: "100 Mill Rd",
      delivery_city: "Tulsa",
      delivery_state: "OK",
      delivery_zip: "74103",
      receiving_access: "liftgate",
      customer_notes: "Need a call ahead\nReceiving: Liftgate needed",
      items: [{ product_id: "BW-SL-13GV-14F-125", product_name: "Single-loop bale ties", quantity: 5 }],
    });
    assert.equal(distinctVendorDeliveryNotes(order), "Need a call ahead");
    const draft = buildVendorFreightRequestDraft(order, { contact_name: "Kennedy Rogers" });
    assert.equal((draft.text.match(/Receiving:/g) || []).length, 1);
    assert.match(draft.text, /Need a call ahead/);
  });

  it("rebuilds the single-vendor draft from the newly checked vendor", () => {
    assert.match(ORDER_ROUTE, /searchParams.get\("vendor_id"\)/);
    assert.match(ORDERS_CLIENT, /vendor_id=\$\{encodeURIComponent\(vendorIdForDraft\)\}/);
    assert.match(ORDERS_CLIENT, /selectedVendorIds.length !== 1/);
    assert.match(ORDERS_CLIENT, /AbortController/);
    assert.match(ORDERS_CLIENT, /controller\.abort\(\)/);
    assert.match(ORDERS_CLIENT, /lg:grid-cols-\[300px_minmax\(0,1fr\)\]/);
    assert.match(ORDERS_CLIENT, /Vendor RFQs & Comparison/);
    assert.match(ORDERS_CLIENT, /Copy quote link/);
    assert.match(ORDERS_CLIENT, /Customer Quote & Sales Order/);
    assert.match(ORDERS_CLIENT, /PO & Billing/);
    assert.match(ORDERS_CLIENT, /Shipping & Activity/);
  });
});

describe("multi-vendor RFQ comparison", () => {
  it("computes landed cost and 25% suggested customer total", () => {
    assert.equal(rfqLandedCostCents({ wire_cost_cents: 50000, freight_cost_cents: 12000, delivered_cost_cents: null }), 62000);
    const margin = rfqMarginView(75000, 25);
    assert.equal(margin.suggested_customer_total_cents, 100000);
    assert.equal(margin.gross_margin_cents, 25000);
    assert.equal(margin.gross_margin_pct, 25);
  });

  it("selects a winner onto the existing order-to-cash vendor quote fields", async () => {
    const order = await upsertOpsFromQuote({
      orderId: "33333333-3333-3333-3333-333333333333",
      customer_name: "Alex Rivera",
      company: "Rivera Recycling",
      email: "alex@rivera.example",
      delivery_address: "100 Mill Rd",
      delivery_city: "Tulsa",
      delivery_state: "OK",
      delivery_zip: "74103",
      receiving_access: "commercial_dock",
      items: [{ product_id: "BW-SL-13GV-14F-125", product_name: "Single-loop bale ties", quantity: 5 }],
    });
    await upsertVendorRfq(order.id, "vendor-a", { status: "requested", wire_cost_cents: 40000 });
    await upsertVendorRfq(order.id, "vendor-b", { status: "requested", wire_cost_cents: 42000 });
    await saveVendorRfqQuote(order.id, "vendor-a", {
      wire_cost_cents: 40000,
      freight_cost_cents: 15000,
      lead_time: "5 business days",
      notes: "Dock delivery",
    });
    const updated = await selectVendorRfqWinner(order.id, "vendor-a");
    assert.equal(updated.vendor_id, "vendor-a");
    assert.equal(updated.vendor_wire_cost_cents, 40000);
    assert.equal(updated.vendor_freight_cost_cents, 15000);
    assert.equal(updated.vendor_delivered_cost_cents, 55000);
    assert.equal(updated.ops_status, "vendor_quoted");
    assert.equal(updated.customer_delivered_total_cents, Math.round(55000 / 0.75));
    const views = await listVendorRfqViews(updated);
    assert.equal(views.find((row) => row.vendor_id === "vendor-a")?.status, "selected");
    assert.equal(views.find((row) => row.vendor_id === "vendor-b")?.status, "declined");
  });
});

describe("admin leads and RFQ migration", () => {
  it("reads leads through the service-role client after admin auth", () => {
    assert.match(LEADS_ROUTE, /getSupabaseAdmin/);
    assert.doesNotMatch(LEADS_ROUTE, /from "@\/lib\/supabase"/);
  });

  it("creates a service-role-only multi-vendor RFQ table", () => {
    assert.match(MIGRATION, /wire_order_vendor_rfqs/);
    assert.match(MIGRATION, /ENABLE ROW LEVEL SECURITY/);
    assert.match(MIGRATION, /REVOKE ALL ON TABLE public.wire_order_vendor_rfqs FROM PUBLIC, anon, authenticated/);
    assert.match(MIGRATION, /UNIQUE \(order_id, vendor_id\)/);
  });
});
