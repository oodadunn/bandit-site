import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getBoxWire, getStumpSpool, getWireSku } from "../lib/wire-catalog";
import {
  clampQuoteQuantity,
  getQuoteProduct,
  quoteFamilyFromParams,
} from "../lib/quote-products";
import { priceForQuantity } from "../lib/pricing";
import { productImageForWireItems } from "../lib/email";
import { isDirectCheckoutEnabled } from "../lib/direct-checkout";

const QUOTE_PAGE = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");
const QUOTE_LAYOUT = readFileSync(new URL("../app/quote/layout.tsx", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const WIRE_ORDER = readFileSync(new URL("../app/wire/order/page.tsx", import.meta.url), "utf8");
const STUMP_PAGE = readFileSync(new URL("../app/wire/stump/page.tsx", import.meta.url), "utf8");

const FORBIDDEN = [
  /jason@oodaloli\.com/i,
  /Hattiesburg,\s*MS/i,
  /601-447-7987/,
  /American Baling Products/i,
  /Amanda/,
  /24\/7 Dispatch/,
  /baler-down/i,
  /technicians on-site/i,
  /wholesale/i,
  /25%\s*margin/i,
  /\$\/lb/i,
];

describe("/quote Order-to-Cash wiring", () => {
  it("uses WireQuoteBuilder and the live /api/quote flow instead of the legacy lead form", () => {
    assert.match(QUOTE_PAGE, /WireQuoteBuilder/);
    assert.match(QUOTE_PAGE, /includeHorizontalWire/);
    assert.doesNotMatch(QUOTE_PAGE, /QuoteForm/);
    assert.doesNotMatch(QUOTE_PAGE, /lead-webhook/);
    assert.match(QUOTE_BUILDER, /fetch\("\/api\/quote"/);
    assert.match(WIRE_ORDER, /WireQuoteBuilder/);
    assert.doesNotMatch(WIRE_ORDER, /includeHorizontalWire/);
  });

  it("keeps the /quote canonical URL and stump deep links", () => {
    assert.match(QUOTE_PAGE, /canonical:\s*"\/quote"/);
    assert.match(QUOTE_LAYOUT, /canonical:\s*"\/quote"/);
    assert.match(QUOTE_PAGE, /params\.service/);
    assert.match(QUOTE_PAGE, /params\.sku/);
    assert.match(STUMP_PAGE, /\/quote\?service=stump&sku=/);
  });

  it("replaces legacy baler-dispatch copy with wire-forward Bandit Wire LLC copy", () => {
    for (const source of [QUOTE_PAGE, QUOTE_LAYOUT]) {
      assert.match(source, /single-loop/i);
      assert.match(source, /stump/i);
      assert.match(source, /box wire/i);
      assert.match(source, /freight-included/i);
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern, `quote surface matched ${pattern}`);
      }
    }
    assert.match(QUOTE_PAGE, /857-422-6348|BRAND\.phoneDisplay/);
    assert.match(QUOTE_PAGE, /quotes@banditwire\.com/);
    assert.match(QUOTE_PAGE, /orders@banditwire\.com/);
  });
});

describe("quote product catalog", () => {
  it("resolves single-loop, stump, and box wire into Order-to-Cash quote items", () => {
    const tie = getQuoteProduct("1414GV125");
    const spool = getQuoteProduct("HT-11-1800");
    const box = getQuoteProduct("BOX-11-BA-100");
    assert.equal(tie?.kind, "single-loop");
    assert.equal(tie?.minQty, 5);
    assert.equal(spool?.kind, "stump");
    assert.equal(spool?.minQty, 1);
    assert.equal(box?.kind, "box");
    assert.equal(box?.packageLabel, "100 lb box");
    assert.ok(getWireSku("1414GV125"));
    assert.ok(getStumpSpool("HT-11-1800"));
    assert.ok(getBoxWire("BOX-12-BA-100"));
    assert.equal(priceForQuantity("HT-11-1800", 1, null), null);
    assert.equal(priceForQuantity("BOX-11-BA-100", 2, null), null);
  });

  it("honors stump and box deep-link families without breaking catalog SKUs", () => {
    assert.equal(quoteFamilyFromParams({ service: "stump" }), "stump");
    assert.equal(quoteFamilyFromParams({ sku: "BA-10-1800" }), "stump");
    assert.equal(quoteFamilyFromParams({ service: "box" }), "box");
    assert.equal(quoteFamilyFromParams({ sku: "BOX-12-BA-100" }), "box");
    assert.equal(quoteFamilyFromParams({ sku: "1414GV125" }), "single-loop");
    assert.equal(clampQuoteQuantity("single-loop", 1), 5);
    assert.equal(clampQuoteQuantity("stump", 1), 1);
  });

  it("uses the stump/box email image for box wire SKUs", () => {
    assert.match(productImageForWireItems([{ sku: "BOX-11-BA-100" }]).src, /wire-pallet-stump-shipping/);
  });
});

describe("quote-only storefront", () => {
  it("keeps direct checkout off unless the public flag is exactly true", () => {
    const original = process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    assert.equal(isDirectCheckoutEnabled(), false);
    if (original === undefined) delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    else process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = original;
  });
});
