import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { formatBundleUnitRates, formatUsd, retailQuoteForSku } from "../lib/pricing";
import { getWireSku } from "../lib/wire-catalog";

const SELECTOR = readFileSync(new URL("../components/WireSkuSelector.tsx", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const THANK_YOU = readFileSync(new URL("../components/QuoteThankYou.tsx", import.meta.url), "utf8");
const ACCOUNT_ORDERS = readFileSync(new URL("../app/account/orders/page.tsx", import.meta.url), "utf8");
const CATALOG = readFileSync(new URL("../components/WireCatalog.tsx", import.meta.url), "utf8");
const SKU_TABLES = readFileSync(new URL("../components/SkuSpecTables.tsx", import.meta.url), "utf8");
const PRODUCT_PANEL = readFileSync(new URL("../components/ProductOrderPanel.tsx", import.meta.url), "utf8");
const FIND_MY_WIRE = readFileSync(new URL("../components/FindMyWireSelector.tsx", import.meta.url), "utf8");

describe("retail unit rates", () => {
  it("derives per-pound and per-tie prices from the live bundle price", () => {
    const product = getWireSku("BW-SL-13GV-14F-125");
    assert.ok(product);
    const quote = retailQuoteForSku(product!, 1);
    const under = formatBundleUnitRates(quote.underPalletUnitCents, product!.weightLb, product!.tiesPerBundle);
    const pallet = formatBundleUnitRates(quote.fullPalletUnitCents ?? 0, product!.weightLb, product!.tiesPerBundle);
    assert.match(under, /\/lb/);
    assert.match(under, /\/tie/);
    assert.match(pallet, /\/lb/);
    assert.equal(
      under,
      `${formatUsd(quote.underPalletUnitCents / 100 / product!.weightLb)}/lb · ${formatUsd(quote.underPalletUnitCents / 100 / product!.tiesPerBundle)}/tie`
    );
    assert.doesNotMatch(under, /NaN/);
  });

  it("shows per-pound only when a SKU has no tie count", () => {
    assert.equal(formatBundleUnitRates(10000, 100, null), "$1.00/lb");
    assert.equal(formatBundleUnitRates(10000, 0, 0), "");
    assert.doesNotMatch(formatBundleUnitRates(10000, 100, undefined), /NaN|\/tie/);
  });

  it("shows unit prices on the quote selector and quote line readout", () => {
    assert.match(SELECTOR, /showUnitPrices/);
    assert.match(QUOTE_BUILDER, /showUnitPrices/);
    assert.match(CATALOG, /showUnitPrices/);
    assert.match(SKU_TABLES, /showUnitPrices/);
    assert.match(PRODUCT_PANEL, /showUnitPrices/);
    assert.match(FIND_MY_WIRE, /showUnitPrices/);
  });
});

describe("thank-you account creation", () => {
  it("offers a passwordless account card without forcing signup on /quote", () => {
    assert.match(THANK_YOU, /CreateAccountCard/);
    assert.match(ACCOUNT_ORDERS, /\/api\/wire-quotes/);
    assert.match(ACCOUNT_ORDERS, /accountAuthHeaders/);
  });
});
