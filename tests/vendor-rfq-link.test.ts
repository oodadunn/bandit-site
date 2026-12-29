import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { getOpsOrder, resetOrderOpsStoreForTests, updateOpsOrder, upsertOpsFromQuote } from "../lib/order-to-cash";
import {
  buildVendorFreightRequestDraft,
  vendorFreightSendPayload,
  VENDOR_FREIGHT_QUOTE_CTA,
} from "../lib/order-to-cash-emails";
import {
  loadPublicVendorRfq,
  parseFreightCostCents,
  setVendorRfqLinkSendEmailForTests,
  submitPublicVendorRfqQuote,
} from "../lib/vendor-rfq-link";
import {
  generateVendorRfqResponseToken,
  listVendorRfqViews,
  resetVendorRfqStoreForTests,
  selectVendorRfqWinner,
  upsertVendorRfq,
  vendorRfqQuoteUrl,
} from "../lib/vendor-rfqs";
import type { EmailPayload } from "../lib/email";

const TOKEN_MIGRATION = readFileSync(
  new URL("../supabase/migrations/20261222_vendor_rfq_response_tokens.sql", import.meta.url),
  "utf8"
);
const PUBLIC_PAGE = readFileSync(new URL("../app/vendor-rfq/[token]/page.tsx", import.meta.url), "utf8");
const PUBLIC_CLIENT = readFileSync(new URL("../app/vendor-rfq/[token]/VendorRfqClient.tsx", import.meta.url), "utf8");
const ORDERS_CLIENT = readFileSync(new URL("../app/admin/(portal)/orders/OrdersClient.tsx", import.meta.url), "utf8");
const ACTION_ROUTE = readFileSync(new URL("../app/api/admin/orders/[id]/action/route.ts", import.meta.url), "utf8");

const FORBIDDEN = [/Hattiesburg/i, /jason@oodaloli\.com/i, /601-447-7987/, /alex@rivera\.example/i, /25%\s*margin/i, /\$\/lb/i];

beforeEach(() => {
  resetOrderOpsStoreForTests();
  resetVendorRfqStoreForTests();
  setVendorRfqLinkSendEmailForTests(null);
});

async function seedOrder() {
  return upsertOpsFromQuote({
    orderId: "44444444-4444-4444-4444-444444444444",
    customer_name: "Alex Rivera",
    company: "Rivera Recycling",
    email: "alex@rivera.example",
    delivery_address: "100 Mill Rd",
    delivery_city: "Tulsa",
    delivery_state: "OK",
    delivery_zip: "74103",
    receiving_access: "liftgate",
    customer_notes: "Call before delivery",
    product_subtotal: 1880,
    items: [
      {
        product_id: "BW-SL-13GV-14F-125",
        product_name: "13 ga × 14 ft single-loop ties",
        quantity: 5,
        gauge: "13",
        length_ft: 14,
        package_label: "125 ties / 40.5 lb bundle",
        unit_price: 376,
        line_total: 1880,
      },
    ],
  });
}

describe("vendor RFQ response tokens", () => {
  it("adds an unguessable unique response token and backfills existing rows", () => {
    assert.match(TOKEN_MIGRATION, /ADD COLUMN IF NOT EXISTS response_token TEXT/);
    assert.match(TOKEN_MIGRATION, /response_token_expires_at/);
    assert.match(TOKEN_MIGRATION, /gen_random_uuid\(\)/);
    assert.match(TOKEN_MIGRATION, /wire_order_vendor_rfqs_response_token_key UNIQUE \(response_token\)/);
    assert.match(TOKEN_MIGRATION, /idx_wire_order_vendor_rfqs_response_token/);
    const token = generateVendorRfqResponseToken();
    assert.match(token, /^[a-f0-9]{64}$/);
    assert.notEqual(token, generateVendorRfqResponseToken());
  });

  it("puts a Bandit-green quote CTA on single-vendor and multi-vendor RFQ emails", async () => {
    const order = await seedOrder();
    const token = generateVendorRfqResponseToken();
    const quoteUrl = vendorRfqQuoteUrl(token);
    const draft = buildVendorFreightRequestDraft(order, { contact_name: "Kennedy Rogers" }, quoteUrl);
    const payload = vendorFreightSendPayload(order, {
      vendor: { contact_name: "Kennedy Rogers", email: "kennedy@vendor.example" },
      quoteUrl,
    });
    for (const surface of [draft.text, draft.html, payload.text, payload.html]) {
      assert.match(surface, /Submit Freight Quote Online/);
      assert.match(surface, new RegExp(quoteUrl.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.match(surface, /reply to this email if you prefer/i);
      for (const pattern of FORBIDDEN) assert.doesNotMatch(surface, pattern);
    }
    assert.match(payload.html, /#39FF14/);
    assert.equal(VENDOR_FREIGHT_QUOTE_CTA, "Submit Freight Quote Online →");
    assert.match(ACTION_ROUTE, /ensureVendorRfqResponseToken/);
    assert.match(ACTION_ROUTE, /quoteUrl/);
  });
});

describe("public vendor freight quote page", () => {
  it("shows destination, receiving, and SKU specs without customer email or retail pricing", async () => {
    const order = await seedOrder();
    const rfq = await upsertVendorRfq(order.id, "vendor-american-baling-products", {
      status: "requested",
      wire_cost_cents: 40000,
    });
    const view = await loadPublicVendorRfq(rfq.response_token!);
    assert.ok(view);
    assert.equal(view?.destination, "Tulsa, OK, 74103");
    assert.equal(view?.receiving_type, "Liftgate delivery");
    assert.equal(view?.delivery_notes, "Call before delivery");
    assert.equal(view?.items[0]?.sku, "1413GV125 (BW-SL-13GV-14F-125)");
    assert.equal(view?.items[0]?.gauge, "13 ga");
    assert.equal(view?.items[0]?.length, "14 ft");
    assert.equal(view?.items[0]?.ties_per_bundle, 125);
    assert.equal(view?.items[0]?.weight_lb, 40.5);
    assert.match(view?.items[0]?.quantity_label || "", /5 bundles/);
    const serialized = JSON.stringify(view);
    assert.doesNotMatch(serialized, /alex@rivera\.example/);
    assert.doesNotMatch(serialized, /unit_price|line_total|product_subtotal|target_margin|gross_margin/);
    assert.doesNotMatch(serialized, /1880/);
    for (const pattern of [/Hattiesburg/i, /jason@oodaloli\.com/i, /601-447-7987/]) {
      assert.doesNotMatch(serialized, pattern);
      assert.doesNotMatch(PUBLIC_PAGE, pattern);
      assert.doesNotMatch(PUBLIC_CLIENT, pattern);
    }
    assert.match(PUBLIC_CLIENT, /LTL Freight Cost/);
    assert.match(PUBLIC_CLIENT, /Lead Time \/ Ship Window/);
    assert.match(PUBLIC_CLIENT, /Origin Warehouse/);
    const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");
    assert.match(layout, /hideRetailProvider/);
    assert.match(layout, /pathname.startsWith\("\/vendor-rfq"\)/);
    assert.match(ORDERS_CLIENT, /Copy quote link/);
  });

  it("saves a vendor quote onto the RFQ row without selecting a winner or emailing the customer", async () => {
    const order = await seedOrder();
    await updateOpsOrder(order.id, { ops_status: "vendor_freight_requested" });
    const rfq = await upsertVendorRfq(order.id, "vendor-american-baling-products", {
      status: "requested",
      wire_cost_cents: 40000,
    });
    const sent: EmailPayload[] = [];
    setVendorRfqLinkSendEmailForTests(async (payload) => {
      sent.push(payload);
      return { ok: true, transport: "log" };
    });

    assert.equal(parseFreightCostCents("$185.50"), 18550);
    const first = await submitPublicVendorRfqQuote(rfq.response_token!, {
      freight_cost: "185.50",
      lead_time: "2-day transit, ships tomorrow",
      origin_warehouse: "MO warehouse",
      notes: "Liftgate confirmed",
    });
    assert.equal(first.ok, true);
    const stored = (await listVendorRfqViews((await getOpsOrder(order.id))!)).find(
      (row) => row.vendor_id === "vendor-american-baling-products"
    );
    assert.equal(stored?.status, "quoted");
    assert.equal(stored?.freight_cost_cents, 18550);
    assert.equal(stored?.lead_time, "2-day transit, ships tomorrow");
    assert.equal(stored?.origin_warehouse, "MO warehouse");
    assert.equal(stored?.notes, "Liftgate confirmed");
    assert.ok(stored?.quoted_at);
    const after = await getOpsOrder(order.id);
    assert.equal(after?.ops_status, "vendor_freight_requested");
    assert.equal(after?.vendor_id, null);
    assert.equal(after?.customer_quote_sent_at, null);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.to, "jason@banditwire.com");
    assert.equal(sent[0]?.bcc, "jason@oodaloli.com");
    assert.match(sent[0]?.text || "", /\$185\.50/);
    assert.match(sent[0]?.text || "", /2-day transit, ships tomorrow/);
    assert.match(sent[0]?.text || "", /\/admin\/orders/);
    assert.doesNotMatch(JSON.stringify(first.ok ? first.view : {}), /alex@rivera\.example/);

    const updated = await submitPublicVendorRfqQuote(rfq.response_token!, {
      freight_cost: "199.00",
      lead_time: "ships Friday",
      origin_warehouse: "MO warehouse",
      notes: "Updated window",
    });
    assert.equal(updated.ok, true);
    if (updated.ok) {
      assert.equal(updated.view.submitted?.freight_cost, "199.00");
      assert.equal(updated.view.submitted?.lead_time, "ships Friday");
    }
  });

  it("closes the quote window after a winner is selected", async () => {
    const order = await seedOrder();
    const rfq = await upsertVendorRfq(order.id, "vendor-american-baling-products", {
      status: "requested",
      wire_cost_cents: 40000,
    });
    await submitPublicVendorRfqQuote(rfq.response_token!, {
      freight_cost: "150",
      lead_time: "5 business days",
    });
    await selectVendorRfqWinner(order.id, "vendor-american-baling-products");
    const view = await loadPublicVendorRfq(rfq.response_token!);
    assert.equal(view?.quote_open, false);
    assert.match(view?.closed_message || "", /quote window/i);
    const blocked = await submitPublicVendorRfqQuote(rfq.response_token!, {
      freight_cost: "175",
      lead_time: "too late",
    });
    assert.equal(blocked.ok, false);
    if (!blocked.ok) assert.equal(blocked.status, 409);
  });
});
