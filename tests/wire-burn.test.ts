import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { MIN_BUNDLES_PER_SKU } from "../lib/pricing";
import { getBoxWire, getStumpSpool, getWireSku } from "../lib/wire-catalog";
import {
  BALES_PER_WEEK_PRESETS,
  DEFAULT_WIRE_BURN_INPUT,
  HORIZONTAL_CLASSES,
  LTL_LIFTGATE_LB,
  VERTICAL_CLASSES,
  WEEKS_PER_MONTH,
  bundlesForTies,
  calculateWireBurn,
  catalogHasCalculatorSkus,
  closedDoorLengthsForGauge,
  liftgateStatus,
  monthlyTieCount,
  resolveMachineSpec,
} from "../lib/wire-burn";

const HOME = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const CALCULATOR = readFileSync(new URL("../components/HomeWireCalculator.tsx", import.meta.url), "utf8");
const FINDER = readFileSync(new URL("../components/FindMyWireSelector.tsx", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const WIRE_ORDER = readFileSync(new URL("../app/wire/order/page.tsx", import.meta.url), "utf8");
const QUOTE_PAGE = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");

describe("homepage wire burn math", () => {
  it("uses 4.33 weeks and ceils single-loop bundles from the SKU pack count", () => {
    assert.equal(WEEKS_PER_MONTH, 4.33);
    assert.equal(monthlyTieCount(25, 5), 25 * 5 * 4.33);
    assert.equal(bundlesForTies(541.25, 125), 5);
    assert.equal(bundlesForTies(125, 125), 1);
    assert.equal(bundlesForTies(126, 125), 2);
    assert.equal(bundlesForTies(250, 250), 1);
  });

  it("defaults to a 60×30 vertical at 25 bales/week with live 14 ga OCC numbers", () => {
    const result = calculateWireBurn(DEFAULT_WIRE_BURN_INPUT);
    assert.equal(result.kind, "single-loop");
    if (result.kind !== "single-loop") return;
    assert.equal(result.product.sku, "BW-SL-14GV-14F-125");
    assert.equal(result.product.gauge, 14);
    assert.equal(result.product.lengthFt, 14);
    assert.equal(result.product.tiesPerBundle, 125);
    assert.equal(result.strandsPerBale, 5);
    assert.equal(result.tiesPerMonth, 25 * 5 * 4.33);
    assert.equal(result.bundlesPerMonth, Math.ceil((25 * 5 * 4.33) / 125));
    assert.equal(result.orderBundles, Math.max(MIN_BUNDLES_PER_SKU, result.bundlesPerMonth));
    assert.match(result.quoteHref, /\/quote\?sku=BW-SL-14GV-14F-125&qty=/);
  });

  it("keeps US vertical classes to 60×30 and 72×30 / 72×40 and supports a 5 bale preset", () => {
    assert.deepEqual(
      VERTICAL_CLASSES.map((row) => row.id),
      ["60x30", "72x30"]
    );
    assert.equal(BALES_PER_WEEK_PRESETS[0], 5);
    assert.deepEqual([...BALES_PER_WEEK_PRESETS], [5, 10, 25, 50, 100, 200]);
    assert.doesNotMatch(CALCULATOR, /30″–36″ Compact|48×30 Mid-Size/);
    assert.doesNotMatch(FINDER, /30″–36″ Compact|48×30 Mid-Size|Vertical 48×30/);
    assert.doesNotMatch(QUOTE_BUILDER, /30″–36″ Compact|48×30 Mid-Size/);
    assert.doesNotMatch(WIRE_ORDER, /30″–36″ Compact|48×30 Mid-Size/);
    assert.doesNotMatch(QUOTE_PAGE, /30″–36″ Compact|48×30 Mid-Size/);
    assert.match(CALCULATOR, /BALES_PER_WEEK_PRESETS/);
    assert.match(CALCULATOR, /Wire length/);
    assert.match(FINDER, /Wire length/);

    const five = calculateWireBurn({ ...DEFAULT_WIRE_BURN_INPUT, balesPerWeek: 5 });
    assert.equal(five.kind, "single-loop");
    if (five.kind === "single-loop") {
      assert.equal(five.balesPerWeek, 5);
      assert.equal(five.tiesPerMonth, 5 * 5 * 4.33);
    }

    const wide = calculateWireBurn({ ...DEFAULT_WIRE_BURN_INPUT, verticalClass: "72x30" });
    assert.equal(wide.kind, "single-loop");
    if (wide.kind === "single-loop") {
      assert.equal(wide.product.sku, "BW-SL-13GV-14F-125");
      assert.equal(wide.strandsPerBale, 6);
      assert.match(wide.strandLabel, /5–6/);
    }

    const plastic = calculateWireBurn({ ...DEFAULT_WIRE_BURN_INPUT, material: "plastic" });
    assert.equal(plastic.kind, "single-loop");
    if (plastic.kind === "single-loop") assert.equal(plastic.product.sku, "BW-SL-12GV-14F-125");

    const heavy = calculateWireBurn({ ...DEFAULT_WIRE_BURN_INPUT, material: "heavy" });
    assert.equal(heavy.kind, "single-loop");
    if (heavy.kind === "single-loop") assert.equal(heavy.product.sku, "BW-SL-13GV-14F-125");
  });

  it("never recommends 11 ga black annealed or double-loop ties on verticals", () => {
    for (const verticalClass of ["60x30", "72x30"] as const) {
      for (const material of ["occ", "heavy", "plastic"] as const) {
        const spec = resolveMachineSpec({
          ...DEFAULT_WIRE_BURN_INPUT,
          verticalClass,
          material,
        });
        assert.equal(spec.kind, "single-loop");
        if (spec.kind !== "single-loop") continue;
        const product = getWireSku(spec.sku);
        assert.ok(product, spec.sku);
        assert.equal(product?.format, "single-loop");
        assert.equal(product?.finish, "Galvanized");
        assert.notEqual(product?.gauge, 11);
      }
    }
  });
});

describe("horizontal routing", () => {
  it("keeps closed-door manuals on 12–13 ga single-loop ties with a live length picker", () => {
    assert.equal(HORIZONTAL_CLASSES[0]?.id, "closed-door");
    assert.deepEqual(closedDoorLengthsForGauge(13), [13, 14, 15, 16, 17, 18, 19, 20, 21]);
    assert.deepEqual(closedDoorLengthsForGauge(12), [13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);

    const result = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      family: "horizontal",
      horizontalClass: "closed-door",
      material: "heavy",
    });
    assert.equal(result.kind, "single-loop");
    if (result.kind !== "single-loop") return;
    assert.equal(result.product.sku, "BW-SL-13GV-14F-125");
    assert.equal(result.strandsPerBale, 5);

    const heavyDuty = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      family: "horizontal",
      horizontalClass: "closed-door",
      closedDoorSize: "72x30",
      material: "heavy",
      tieLengthFt: 16,
    });
    assert.equal(heavyDuty.kind, "single-loop");
    if (heavyDuty.kind !== "single-loop") return;
    assert.equal(heavyDuty.product.sku, "BW-SL-13GV-16F-125");
    assert.equal(heavyDuty.product.lengthFt, 16);

    const plasticLong = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      family: "horizontal",
      horizontalClass: "closed-door",
      material: "plastic",
      tieLengthFt: 22,
    });
    assert.equal(plasticLong.kind, "single-loop");
    if (plasticLong.kind !== "single-loop") return;
    assert.equal(plasticLong.product.sku, "BW-SL-12GV-22F-125");

    const snapped = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      family: "horizontal",
      horizontalClass: "closed-door",
      material: "heavy",
      tieLengthFt: 22,
    });
    assert.equal(snapped.kind, "single-loop");
    if (snapped.kind !== "single-loop") return;
    assert.equal(snapped.product.sku, "BW-SL-13GV-21F-125");
    assert.match(snapped.product.sku, /^BW-SL-/);
  });

  it("routes open-end auto-tie to box wire, never single-loop ties", () => {
    const result = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      family: "horizontal",
      horizontalClass: "open-end-autotie",
    });
    assert.equal(result.kind, "box");
    if (result.kind !== "box") return;
    assert.equal(result.sku, "BW-BX-12BA-100");
    assert.ok(getBoxWire(result.sku));
    assert.equal(getWireSku(result.sku), undefined);
    assert.match(result.quoteHref, /service=box/);
    assert.ok(result.packagesPerMonth >= 1);
    assert.ok(result.lbPerMonth > 0);
  });

  it("routes two-ram machines to hi-tensile carrier spools, never box wire", () => {
    const result = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      family: "horizontal",
      horizontalClass: "two-ram",
    });
    assert.equal(result.kind, "stump");
    if (result.kind !== "stump") return;
    assert.equal(result.sku, "BW-ST-12HT-1800");
    assert.ok(getStumpSpool(result.sku));
    assert.equal(getBoxWire(result.sku), undefined);
    assert.match(result.lengthNote, /not 100 lb box wire/);
    assert.match(result.quoteHref, /service=stump/);
  });
});

describe("order cadence, pallet comparison, and liftgate threshold", () => {
  it("surfaces the 2,500 lb liftgate note as shipment weight approaches the limit", () => {
    assert.equal(liftgateStatus(1999), "ok");
    assert.equal(liftgateStatus(2000), "approaching");
    assert.equal(liftgateStatus(LTL_LIFTGATE_LB), "over");

    const high = calculateWireBurn({
      ...DEFAULT_WIRE_BURN_INPUT,
      balesPerWeek: 200,
      verticalClass: "72x30",
    });
    assert.equal(high.kind, "single-loop");
    if (high.kind !== "single-loop") return;
    assert.ok(high.shipmentWeightLb > 0);
    assert.equal(high.liftgate, liftgateStatus(high.shipmentWeightLb));
  });

  it("compares monthly bundles with a full pallet using published bundle counts", () => {
    const result = calculateWireBurn(DEFAULT_WIRE_BURN_INPUT);
    assert.equal(result.kind, "single-loop");
    if (result.kind !== "single-loop") return;
    assert.ok(result.bundlesPerGaylord && result.bundlesPerGaylord > 0);
    assert.ok(result.underPalletUnitCents > 0);
    assert.ok(result.fullPalletUnitCents && result.fullPalletUnitCents > 0);
    assert.ok(result.palletCostCents && result.palletCostCents > 0);
    assert.ok(result.palletMonths && result.palletMonths > 0);
    assert.ok(result.fullPalletUnitCents! <= result.underPalletUnitCents);
  });

  it("loads every calculator SKU from the live catalog", () => {
    assert.equal(catalogHasCalculatorSkus(), true);
  });
});

describe("homepage calculator placement and brand rules", () => {
  it("places the calculator below Shop by baler and keeps industrial selectors", () => {
    const shopIndex = HOME.indexOf("Shop by baler");
    const calcIndex = HOME.indexOf("<HomeWireCalculator");
    assert.ok(shopIndex >= 0);
    assert.ok(calcIndex > shopIndex);
    assert.match(HOME, /WIRE CALCULATOR|Wire calculator|Wire Calculator/);
    assert.doesNotMatch(CALCULATOR, /rounded-full/);
    assert.match(CALCULATOR, /selector-chip/);
    assert.match(CALCULATOR, /choice-tile/);
    assert.match(CALCULATOR, /Request Delivered Quote/);
    assert.match(CALCULATOR, /prefers-reduced-motion|burn-slider/);
    assert.doesNotMatch(CALCULATOR, /Hattiesburg|jason@oodaloli|wholesale|\$\/lb|per lb/i);
    assert.doesNotMatch(HOME, /Hattiesburg|jason@oodaloli/i);
  });
});
