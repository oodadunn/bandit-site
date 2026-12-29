import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { applyRetailSnapshot, getFallbackRetailSnapshot, retailQuoteForSku } from "../lib/pricing";
import { computeRetailFromCosts, retailFromCost, roundRetailRate } from "../lib/vendor-pricing";
import { comparisonRowsForMargin } from "../lib/vendor-pricing-math";
import { getFallbackRetailSnapshot, unitAmountCentsForWeight } from "../lib/pricing";
import { getWireSku } from "../lib/wire-catalog";

describe("retail margin math", () => {
  it("computes retail as cost / (1 - margin)", () => {
    assert.equal(retailFromCost(1.32, 0.25), 1.76);
    assert.equal(roundRetailRate(retailFromCost(1.42, 0.25)), 1.89);
    assert.equal(roundRetailRate(1.893333), 1.89);
  });

  it("keeps fallback bundle prices when no published row exists", () => {
    applyRetailSnapshot(getFallbackRetailSnapshot());
    const product = getWireSku("BW-SL-14GV-14F-250");
    assert.ok(product);
    const quote = retailQuoteForSku(product, 5);
    assert.equal(quote.underPalletUnitCents, 11780);
    assert.equal(quote.fullPalletUnitCents, 10912);
    assert.equal(quote.fullPalletTotalCents, 545600);
  });

  it("publishes new bundle and pallet prices from vendor cost at 25% margin", () => {
    applyRetailSnapshot(getFallbackRetailSnapshot());
    const published = computeRetailFromCosts(
      { fullPalletPerLb: 1.36, underPalletPerLb: 1.46, stumpPerSpool: null, boxPer100lb: null },
      0.25
    );
    assert.equal(published.fullPalletRetailPerLb, 1.81);
    assert.equal(published.underPalletRetailPerLb, 1.95);
    const product = getWireSku("BW-SL-14GV-14F-250")!;
    applyRetailSnapshot({
      underPalletRetailPerLb: published.underPalletRetailPerLb,
      fullPalletRetailPerLb: published.fullPalletRetailPerLb,
      stumpRetailPerSpool: null,
      boxRetailPer100lb: null,
      skuOverrides: published.skuRetailOverrides,
      source: "published",
      effectiveDate: "2027-01-15",
    });
    const quote = retailQuoteForSku(product, 50);
    assert.equal(quote.tier, "full_pallet");
    assert.ok(quote.unitAmountCents > 10912);
    applyRetailSnapshot(getFallbackRetailSnapshot());
  });

  it("prices preview bundles from the exact retail rate so they match publish to the penny", () => {
    const product = getWireSku("BW-SL-14GV-14F-250")!;
    const underCost = 1.46;
    const published = computeRetailFromCosts(
      { fullPalletPerLb: 1.36, underPalletPerLb: underCost, stumpPerSpool: null, boxPer100lb: null },
      0.25
    );
    const exactCents = unitAmountCentsForWeight(product.weightLb, retailFromCost(underCost, 0.25));
    const roundedRateCents = unitAmountCentsForWeight(product.weightLb, roundRetailRate(retailFromCost(underCost, 0.25)));
    assert.equal(published.skuRetailOverrides[product.sku]?.underPalletUnitCents, exactCents);
    assert.notEqual(exactCents, roundedRateCents);
    const preview = comparisonRowsForMargin(
      { fullPalletPerLb: 1.36, underPalletPerLb: underCost, stumpPerSpool: null, boxPer100lb: null },
      0.25,
      getFallbackRetailSnapshot()
    ).find((row) => row.sku === product.sku);
    assert.ok(preview);
    assert.equal(preview?.newBundle, new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(exactCents / 100));
  });
});
