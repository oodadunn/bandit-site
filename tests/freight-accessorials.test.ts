import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const ACCESSORIALS = readFileSync(new URL("../components/DeliveryAccessorials.tsx", import.meta.url), "utf8");
const ACCESSORIAL_LIB = readFileSync(new URL("../lib/freight/accessorials.ts", import.meta.url), "utf8");
const QUOTE_PAGE = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");
const WIRE_ORDER = readFileSync(new URL("../app/wire/order/page.tsx", import.meta.url), "utf8");
const REORDER_PAGE = readFileSync(new URL("../app/reorder/page.tsx", import.meta.url), "utf8");
const MIGRATION = readFileSync(new URL("../supabase/migrations/20261228_priority1_freight.sql", import.meta.url), "utf8");
const ORDERS_CLIENT = readFileSync(new URL("../app/admin/(portal)/orders/OrdersClient.tsx", import.meta.url), "utf8");

const FORBIDDEN = [/jason@oodaloli\.com/i, /Hattiesburg,\s*MS/i, /601-447-7987/];

describe("destination accessorials on quote forms", () => {
  it("adds optional delivery checkboxes beside the dock and liftgate selector", () => {
    assert.match(QUOTE_BUILDER, /DeliveryAccessorials/);
    assert.match(QUOTE_BUILDER, /residential_delivery/);
    assert.match(QUOTE_BUILDER, /limited_access/);
    assert.match(QUOTE_BUILDER, /delivery_appointment/);
    assert.match(QUOTE_BUILDER, /inside_delivery/);
    assert.match(ACCESSORIALS, /DESTINATION_ACCESSORIAL_FIELDS/);
    assert.match(ACCESSORIAL_LIB, /Residential delivery/);
    assert.match(ACCESSORIAL_LIB, /Limited access/);
    assert.match(ACCESSORIAL_LIB, /Delivery appointment/);
    assert.match(ACCESSORIAL_LIB, /Inside delivery/);
    assert.match(QUOTE_PAGE, /WireQuoteBuilder/);
    assert.match(WIRE_ORDER, /WireQuoteBuilder/);
    assert.match(REORDER_PAGE, /WireQuoteBuilder/);
  });

  it("persists accessorial columns and the shadow-quote log", () => {
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS residential_delivery BOOLEAN/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS limited_access BOOLEAN/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS delivery_appointment BOOLEAN/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS inside_delivery BOOLEAN/);
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS priority1_freight_quotes/);
    assert.match(MIGRATION, /lowest_rate_cents/);
    assert.match(ORDERS_CLIENT, /Priority1 shadow freight/);
    assert.match(ORDERS_CLIENT, /PRIORITY1_API_KEY/);
  });

  it("keeps personal contact details off customer-facing quote surfaces", () => {
    for (const source of [QUOTE_BUILDER, ACCESSORIALS, ACCESSORIAL_LIB, QUOTE_PAGE, WIRE_ORDER, REORDER_PAGE]) {
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern);
      }
    }
    for (const source of [QUOTE_BUILDER, ACCESSORIALS, QUOTE_PAGE, WIRE_ORDER, REORDER_PAGE]) {
      assert.doesNotMatch(source, /Priority1/);
    }
  });
});
