import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BALERS } from "../app/balers/data";
import { GAUGE_DIAMETERS, SITE_FAQS } from "../lib/education";
import { OEM_SKU_MAP } from "../lib/oem-compatibility";
import { ALL_GAUGES } from "../lib/wire-catalog";
import { getBalerSize } from "../lib/baler-match";

const FORMER_DOUBLE_LOOP_IDS = [
  "harmony-45",
  "bramidan-b12",
  "bramidan-b20",
  "bramidan-b30",
  "marathon-vs60",
  "pakrite-pk60",
  "sebright-6048",
] as const;

const SMALL_VERTICAL_IDS = [
  "harmony-30",
  "bramidan-b5",
  "ptr-excel-30",
  "marathon-vs30",
  "pakrite-pk30",
  "global-gb30",
] as const;

describe("baler database wire accuracy", () => {
  it("lists the seven former double-loop verticals as galvanized single-loop", () => {
    for (const id of FORMER_DOUBLE_LOOP_IDS) {
      const baler = BALERS.find((row) => row.id === id);
      assert.ok(baler, id);
      assert.equal(baler?.type, "vertical");
      assert.equal(baler?.wireFormat, "single-loop");
      assert.equal(baler?.wireFinish, "galvanized");
      assert.equal(baler?.wireProductAnchor, "single-loop");
      assert.doesNotMatch(baler?.wireGauge ?? "", /^11 ga$/);
    }
  });

  it("lists the six small 30 in verticals as galvanized 13–14 ga single-loop", () => {
    for (const id of SMALL_VERTICAL_IDS) {
      const baler = BALERS.find((row) => row.id === id);
      assert.ok(baler, id);
      assert.equal(baler?.wireFormat, "single-loop");
      assert.equal(baler?.wireFinish, "galvanized");
      assert.match(baler?.wireGauge ?? "", /13–14 ga|14 ga/);
      assert.doesNotMatch(baler?.wireGauge ?? "", /11 ga/);
    }
    const harmony30 = BALERS.find((row) => row.id === "harmony-30");
    assert.equal(harmony30?.wireGauge, "14 ga");
    assert.match(harmony30?.wireLength ?? "", /9\.5 ft/);
    assert.match(harmony30?.wireNote ?? "", /not a stocked Bandit SKU|9\.5 ft is not a stocked/);
  });

  it("maps two-ram balers to stand/carrier/stump wire, never box wire", () => {
    const twoRam = BALERS.filter((row) => row.type === "two-ram");
    assert.ok(twoRam.length >= 2);
    for (const baler of twoRam) {
      assert.equal(baler.wireFormat, "stand-carrier");
      assert.equal(baler.wireProductAnchor, "stump");
      assert.match(baler.wireGauge, /11–12 ga/);
      assert.match(baler.wireGauge, /hi-tensile|black annealed/);
      assert.doesNotMatch(baler.wireFormat, /auto-tie-box/);
    }
    assert.equal(
      BALERS.filter((row) => row.wireFormat === "auto-tie-box" && row.type === "two-ram").length,
      0
    );
  });

  it("does not recommend double-loop or black annealed single-loop on any vertical", () => {
    for (const baler of BALERS.filter((row) => row.type === "vertical")) {
      assert.equal(baler.wireFormat, "single-loop");
      assert.equal(baler.wireFinish, "galvanized");
    }
  });
});

describe("gauge chart, catalog range, and selector defaults", () => {
  it("publishes Washburn & Moen half-gauge diameters", () => {
    const byGauge = Object.fromEntries(GAUGE_DIAMETERS.map((row) => [row.gauge, row.diameter]));
    assert.equal(byGauge["12.5"], "0.099 in");
    assert.equal(byGauge["13.5"], "0.086 in");
    assert.equal(byGauge["14.5"], "0.076 in");
    assert.equal(byGauge["15"], "0.0720 in");
  });

  it("covers the live 11–15 ga catalog, including half gauges", () => {
    assert.deepEqual(ALL_GAUGES, [11, 12, 12.5, 13, 13.5, 14, 14.5, 15]);
    const orderFaq = SITE_FAQS.find((faq) => faq.q === "How do I order single-loop bale ties?");
    assert.ok(orderFaq);
    assert.match(orderFaq?.a ?? "", /11–15 ga/);
    assert.match(orderFaq?.a ?? "", /12\.5, 13\.5, and 14\.5/);
  });

  it("keeps baler-size pages on gauge and length ranges instead of a single SKU preset", () => {
    const sizePage = readFileSync(new URL("../app/wire/by-baler/[size]/page.tsx", import.meta.url), "utf8");
    const selector = readFileSync(new URL("../components/WireSkuSelector.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(sizePage, /BALER_WIRE_PRESETS|Quick baler presets|60×30 Standard OCC|72×30 \/ Heavy OCC|Extra-Heavy \/ Plastics/);
    assert.doesNotMatch(sizePage, /orderPreset/);
    assert.doesNotMatch(sizePage, /sku=\$\{/);
    assert.match(sizePage, /\/wire\/order/);
    assert.match(sizePage, /typicalLengthsFt/);
    assert.doesNotMatch(selector, /Quick baler presets|BALER_WIRE_PRESETS/);

    const sixty = getBalerSize("60x30");
    const seventyTwo = getBalerSize("72x30");
    assert.deepEqual(sixty?.typicalGauges, [12, 13, 13.5, 14, 14.5]);
    assert.deepEqual(sixty?.typicalLengthsFt, [14]);
    assert.deepEqual(seventyTwo?.typicalGauges, [12, 12.5, 13, 13.5, 14]);
    assert.deepEqual(seventyTwo?.typicalLengthsFt, [14, 15, 16]);
  });
});

describe("site-wide strand counts, mill-spec claims, and liftgate limits", () => {
  it("uses 5–6 strands on 72×30 cards and drops the blanket 4–5 OCC claim", () => {
    const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    const finder = readFileSync(new URL("../components/FindMyWireSelector.tsx", import.meta.url), "utf8");
    const byBaler = readFileSync(new URL("../app/wire/by-baler/page.tsx", import.meta.url), "utf8");
    const sizePage = readFileSync(new URL("../app/wire/by-baler/[size]/page.tsx", import.meta.url), "utf8");
    const choose = readFileSync(new URL("../app/resources/choose-bale-wire/page.tsx", import.meta.url), "utf8");
    const llms = readFileSync(new URL("../app/llms.txt/route.ts", import.meta.url), "utf8");
    const full = readFileSync(new URL("../app/llms-full.txt/route.ts", import.meta.url), "utf8");
    assert.match(finder, /5–6 strands per bale/);
    assert.match(byBaler, /typical 72 in verticals run 5–6/);
    assert.match(sizePage, /5–6 ties per bale/);
    assert.doesNotMatch(home, /4–5 strands per bale/);
    assert.doesNotMatch(finder, /72×30[\s\S]{0,80}4–5 strands/);
    for (const source of [choose, llms, full]) {
      assert.match(source, /every tie slot|3–6/);
      assert.doesNotMatch(source, /normally use 4–5 wire strands/);
    }
  });

  it("does not claim guaranteed mill-spec wire", () => {
    const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(home, /Mill-Spec|mill-spec|mill cert/i);
    assert.match(home, /Galvanized Single-Loop Ties/);
  });

  it("warns dock-less buyers about the common 2,500 lb liftgate limit", () => {
    const delivery = readFileSync(new URL("../app/resources/gaylord-pallet-delivery/page.tsx", import.meta.url), "utf8");
    const quote = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");
    const liftgateFaq = SITE_FAQS.find((faq) => faq.q === "Do I need a liftgate for delivery?");
    assert.match(delivery, /2,500 lb/);
    assert.match(delivery, /2,450 lb/);
    assert.match(quote, /2,500 lb/);
    assert.match(liftgateFaq?.a ?? "", /2,500 lb/);
    assert.match(liftgateFaq?.a ?? "", /bundles, split the pallet/);
  });

  it("separates two-ram stand wire from horizontal box wire in the OEM SKU map", () => {
    const twoRam = OEM_SKU_MAP.find((row) => row.category === "Two-ram auto-tie");
    assert.ok(twoRam);
    assert.match(twoRam?.wireType ?? "", /Stand \/ carrier \/ stump/);
    assert.doesNotMatch(twoRam?.format ?? "", /100 lb box wire/);
    assert.match(twoRam?.gauge ?? "", /11–12 ga hi-tensile/);
  });
});
