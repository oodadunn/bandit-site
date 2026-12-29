import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import * as wireSelector from "../lib/wire-selector";
import {
  applyGaugeChange,
  bundleCountsFor,
  findSkuForSelection,
  lengthsForGauge,
  resolveInitialSelection,
  searchWireSkus,
  snapLengthForGauge,
} from "../lib/wire-selector";

const SELECTOR = readFileSync(new URL("../components/WireSkuSelector.tsx", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const WIRE_ORDER = readFileSync(new URL("../app/wire/order/page.tsx", import.meta.url), "utf8");
const QUOTE_PAGE = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");
const REORDER_PAGE = readFileSync(new URL("../app/reorder/page.tsx", import.meta.url), "utf8");

describe("quick baler presets removal", () => {
  it("does not export single-SKU baler presets from the selector library", () => {
    assert.equal("BALER_WIRE_PRESETS" in wireSelector, false);
    assert.equal("BalerWirePreset" in wireSelector, false);
  });

  it("keeps the cascading selector, SKU search, and quantity buttons without Quick baler presets", () => {
    assert.doesNotMatch(SELECTOR, /Quick baler presets/);
    assert.doesNotMatch(SELECTOR, /BALER_WIRE_PRESETS/);
    assert.doesNotMatch(SELECTOR, /60×30 Standard OCC|72×30 \/ Heavy OCC|Extra-Heavy \/ Plastics/);
    assert.match(SELECTOR, /legend className="input-label">Gauge/);
    assert.match(SELECTOR, /legend className="input-label">Tie length/);
    assert.match(SELECTOR, /legend className="input-label">Ties per bundle/);
    assert.match(SELECTOR, /Know your SKU\?/);
    assert.match(SELECTOR, /Add \{MIN_BUNDLES_PER_SKU\} bundles/);
    assert.match(SELECTOR, /Add 1 pallet/);
    assert.match(QUOTE_BUILDER, /WireSkuSelector/);
    assert.match(WIRE_ORDER, /WireQuoteBuilder/);
    assert.match(QUOTE_PAGE, /WireQuoteBuilder/);
    assert.match(REORDER_PAGE, /WireQuoteBuilder/);
  });
});

describe("cascading wire selection", () => {
  it("filters lengths to the selected gauge", () => {
    assert.deepEqual(lengthsForGauge(15), [7, 8, 9, 10, 11, 12, 13, 14, 15]);
    assert.ok(!lengthsForGauge(15).includes(22));
    assert.ok(lengthsForGauge(11).includes(22));
  });

  it("snaps an unavailable length to 14 ft when the gauge changes", () => {
    const next = applyGaugeChange({ gauge: 11, lengthFt: 22, tiesPerBundle: 62 }, 15);
    assert.deepEqual(next, { gauge: 15, lengthFt: 14, tiesPerBundle: 250 });
    assert.equal(findSkuForSelection(next)?.sku, "BW-SL-15GV-14F-250");
  });

  it("snaps to the closest available length when 14 ft is missing", () => {
    assert.equal(snapLengthForGauge(12.5, 10), 14);
    assert.equal(snapLengthForGauge(12.5, 21), 21);
  });

  it("keeps a valid bundle count and otherwise prefers the standard 125-tie bundle", () => {
    assert.deepEqual(bundleCountsFor(14, 14), [25, 125, 250]);
    assert.deepEqual(bundleCountsFor(12, 14), [125]);
    const kept = applyGaugeChange({ gauge: 14, lengthFt: 14, tiesPerBundle: 250 }, 13);
    assert.equal(kept.tiesPerBundle, 250);
    assert.equal(findSkuForSelection(kept)?.sku, "BW-SL-13GV-14F-250");
    const fallback = applyGaugeChange({ gauge: 14, lengthFt: 14, tiesPerBundle: 25 }, 12);
    assert.equal(fallback.tiesPerBundle, 125);
    assert.equal(findSkuForSelection(fallback)?.sku, "BW-SL-12GV-14F-125");
  });
});

describe("wire selector query preselection", () => {
  it("honors an exact SKU from deep links", () => {
    assert.deepEqual(resolveInitialSelection({ sku: "BW-SL-13GV-14F-125" }), {
      gauge: 13,
      lengthFt: 14,
      tiesPerBundle: 125,
    });
  });

  it("resolves gauge and length query params to a valid SKU", () => {
    const selection = resolveInitialSelection({ gauge: 13, lengthFt: 14 });
    assert.equal(findSkuForSelection(selection)?.sku, "BW-SL-13GV-14F-125");
  });

  it("defaults to the standard 14 ga · 14 ft bundle", () => {
    assert.equal(findSkuForSelection(resolveInitialSelection())?.sku, "BW-SL-14GV-14F-125");
  });
});

describe("SKU search fallback", () => {
  it("returns a compact match list for a known SKU", () => {
    const results = searchWireSkus("BW-SL-13GV-14F-125", 5);
    assert.equal(results[0]?.sku, "BW-SL-13GV-14F-125");
    assert.ok(results.length <= 5);
  });

  it("limits partial SKU matches to five rows", () => {
    const results = searchWireSkus("14", 5);
    assert.equal(results.length, 5);
    assert.ok(results.every((row) => row.sku.toLowerCase().includes("14")));
  });
});
