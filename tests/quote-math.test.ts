import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { quoteMathBreakdown, retailFromCostCents } from "../lib/quote-math";
import { recordVendorQuote, resetOrderOpsStoreForTests, upsertOpsFromQuote } from "../lib/order-to-cash";

const MIGRATION = readFileSync(new URL("../supabase/migrations/20261222_sales_order_checkout.sql", import.meta.url), "utf8");
const ORDERS_CLIENT = readFileSync(new URL("../app/admin/(portal)/orders/OrdersClient.tsx", import.meta.url), "utf8");

describe("admin quote math", () => {
  it("prices Jason's $618.20 landed example at $824.27 with 25% GM on full delivered cost", () => {
    const breakdown = quoteMathBreakdown({
      wireCostCents: 45000,
      freightCostCents: 16820,
      marginPct: 25,
      freightMarkupMode: "full_delivered",
    });
    assert.ok(breakdown);
    assert.equal(breakdown.landedCostCents, 61820);
    assert.equal(breakdown.calculatedCustomerTotalCents, 82427);
    assert.equal(retailFromCostCents(61820, 25), 82427);
    assert.equal(breakdown.overrideActive, false);
    assert.equal(breakdown.customerTotalCents, 82427);
  });

  it("passes freight through at cost when wire-only margin is selected", () => {
    const breakdown = quoteMathBreakdown({
      wireCostCents: 45000,
      freightCostCents: 16820,
      marginPct: 25,
      freightMarkupMode: "wire_only",
    });
    assert.ok(breakdown);
    assert.equal(breakdown.wireRetailCents, 60000);
    assert.equal(breakdown.freightInQuoteCents, 16820);
    assert.equal(breakdown.calculatedCustomerTotalCents, 76820);
    assert.equal(breakdown.freightQuoteLabel, "Pass-through at cost");
  });

  it("recomputes effective margin when a manual override is entered", () => {
    const breakdown = quoteMathBreakdown({
      wireCostCents: 45000,
      freightCostCents: 16820,
      marginPct: 25,
      freightMarkupMode: "full_delivered",
      overrideCents: 80000,
    });
    assert.ok(breakdown);
    assert.equal(breakdown.overrideActive, true);
    assert.equal(breakdown.customerTotalCents, 80000);
    assert.equal(breakdown.grossProfitCents, 18180);
    assert.equal(breakdown.grossMarginPct, 22.7);
  });

  it("persists freight markup mode and leaves the formula total when override is omitted", async () => {
    resetOrderOpsStoreForTests();
    const order = await upsertOpsFromQuote({
      orderId: "44444444-4444-4444-4444-444444444444",
      customer_name: "Alex Rivera",
      company: "Rivera Recycling",
      email: "alex@rivera.example",
      delivery_address: "100 Mill Rd",
      delivery_city: "Tulsa",
      delivery_state: "OK",
      delivery_zip: "74103",
      items: [{ product_id: "BW-SL-14GV-14F-250", product_name: "Single-loop bale ties", quantity: 10 }],
    });
    const saved = await recordVendorQuote(order.id, {
      vendor_wire_cost_cents: 45000,
      vendor_freight_cost_cents: 16820,
      freight_markup_mode: "wire_only",
      target_margin_pct: 25,
    });
    assert.equal(saved.freight_markup_mode, "wire_only");
    assert.equal(saved.customer_total_override, false);
    assert.equal(saved.customer_delivered_total_cents, 76820);
  });

  it("keeps the admin override blank by default and shows the live breakdown", () => {
    assert.match(ORDERS_CLIENT, /Line-by-Line Math Breakdown/);
    assert.match(ORDERS_CLIENT, /25% gross margin on full delivered cost/);
    assert.match(ORDERS_CLIENT, /freight pass-through at cost/);
    assert.match(ORDERS_CLIENT, /Optional — defaults to/);
    assert.match(ORDERS_CLIENT, /Clear override/);
    assert.match(ORDERS_CLIENT, /Manual override active/);
    assert.doesNotMatch(ORDERS_CLIENT, /setCustomerTotal\(dollarsFromCents\(selected\.customer_delivered_total_cents\)\)/);
  });

  it("adds freight markup and payment columns with additive SQL", () => {
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS freight_markup_mode/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS customer_total_override/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS stripe_payment_intent_id/);
    assert.doesNotMatch(MIGRATION, /DROP COLUMN|DROP TABLE/i);
  });
});
