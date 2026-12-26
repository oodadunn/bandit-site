import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getWireSku } from "../lib/wire-catalog";
import {
  BALER_WIRE_PRESETS,
  applyGaugeChange,
  bundleCountsFor,
  findSkuForSelection,
  lengthsForGauge,
  resolveInitialSelection,
  searchWireSkus,
  snapLengthForGauge,
} from "../lib/wire-selector";

describe("baler wire presets", () => {
  it("resolves the three common presets to real catalog SKUs", () => {
    assert.deepEqual(
      BALER_WIRE_PRESETS.map((preset) => preset.sku),
      ["1414GV125", "1413GV125", "1412GV125"]
    );
    for (const preset of BALER_WIRE_PRESETS) {
      const product = getWireSku(preset.sku);
      assert.ok(product, preset.sku);
      assert.equal(product?.gauge, preset.gauge);
      assert.equal(product?.lengthFt, preset.lengthFt);
      assert.equal(product?.tiesPerBundle, 125);
    }
  });

  it("matches guide gauges: 14 ga standard OCC, 13 ga heavy OCC, 12 ga plastics", () => {
    const byId = Object.fromEntries(BALER_WIRE_PRESETS.map((preset) => [preset.id, preset]));
    assert.equal(byId["60x30-standard"]?.gauge, 14);
    assert.equal(byId["60x30-standard"]?.detail, "14 ga · 14 ft");
    assert.equal(byId["72x30-heavy"]?.gauge, 13);
    assert.equal(byId["72x30-heavy"]?.detail, "13 ga · 14 ft");
    assert.equal(byId["extra-heavy-plastics"]?.gauge, 12);
    assert.equal(byId["extra-heavy-plastics"]?.detail, "12 ga · 14 ft");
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
    assert.equal(findSkuForSelection(next)?.sku, "1415GV250");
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
    assert.equal(findSkuForSelection(kept)?.sku, "1413GV250");
    const fallback = applyGaugeChange({ gauge: 14, lengthFt: 14, tiesPerBundle: 25 }, 12);
    assert.equal(fallback.tiesPerBundle, 125);
    assert.equal(findSkuForSelection(fallback)?.sku, "1412GV125");
  });
});

describe("wire selector query preselection", () => {
  it("honors an exact SKU from deep links", () => {
    assert.deepEqual(resolveInitialSelection({ sku: "1413GV125" }), {
      gauge: 13,
      lengthFt: 14,
      tiesPerBundle: 125,
    });
  });

  it("resolves gauge and length query params to a valid SKU", () => {
    const selection = resolveInitialSelection({ gauge: 13, lengthFt: 14 });
    assert.equal(findSkuForSelection(selection)?.sku, "1413GV125");
  });

  it("defaults to the standard 14 ga · 14 ft bundle", () => {
    assert.equal(findSkuForSelection(resolveInitialSelection())?.sku, "1414GV125");
  });
});

describe("SKU search fallback", () => {
  it("returns a compact match list for a known SKU", () => {
    const results = searchWireSkus("1413GV125", 5);
    assert.equal(results[0]?.sku, "1413GV125");
    assert.ok(results.length <= 5);
  });

  it("limits partial SKU matches to five rows", () => {
    const results = searchWireSkus("14", 5);
    assert.equal(results.length, 5);
    assert.ok(results.every((row) => row.sku.toLowerCase().includes("14")));
  });
});
