import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { normalizeCheckoutItems } from "../lib/checkout";
import { MIN_BUNDLES_PER_SKU } from "../lib/pricing";

describe("checkout item normalization", () => {
  it("rejects quantities below the 5-bundle minimum", () => {
    const result = normalizeCheckoutItems([{ sku: "BW-SL-11GV-12F-62", quantity: MIN_BUNDLES_PER_SKU - 1 }]);
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.match(result.error, /between 5 and/);
    }
  });

  it("accepts the smoke-test one-time quantity and prices by bundle", () => {
    const result = normalizeCheckoutItems([{ sku: "BW-SL-11GV-12F-62", quantity: 5 }]);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.items[0]?.sku, "BW-SL-11GV-12F-62");
      assert.equal(result.items[0]?.quantity, 5);
      assert.ok((result.items[0]?.unitAmountCents ?? 0) > 0);
      assert.equal(result.items[0]?.lineTotalCents, (result.items[0]?.unitAmountCents ?? 0) * 5);
    }
  });

  it("accepts the smoke-test subscription quantity", () => {
    const result = normalizeCheckoutItems([{ sku: "BW-SL-11GV-12F-62", quantity: 80 }]);
    assert.equal(result.ok, true);
    if (result.ok) {
      assert.equal(result.items[0]?.quantity, 80);
    }
  });
});

describe("Checkout Session create params", () => {
  it("uses allowed_payment_method_types for card and ACH", () => {
    const source = readFileSync(new URL("../lib/checkout.ts", import.meta.url), "utf8");
    assert.match(source, /allowed_payment_method_types:\s*\["card", "us_bank_account"\]/);
    assert.doesNotMatch(source, /(?<!allowed_)payment_method_types\s*:/);
    assert.match(source, /isDirectCheckoutEnabled/);
  });
});
