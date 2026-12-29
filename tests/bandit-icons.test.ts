import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  BoxWireIcon,
  HorizontalAutoTieBalerIcon,
  HorizontalManualBalerIcon,
  SingleLoopTieIcon,
  StumpWireIcon,
  VerticalBalerIcon,
  WireFormatIcon,
} from "../components/bandit-icons";
import WireGaugeIndicator from "../components/WireGaugeIndicator";
import {
  formatGaugeMark,
  gaugeBarDisplayPx,
  gaugeStrokeWidth,
  parsePrimaryGauge,
} from "../lib/wire-gauge";

const ICONS = readFileSync(new URL("../components/bandit-icons.tsx", import.meta.url), "utf8");
const CALCULATOR = readFileSync(new URL("../components/HomeWireCalculator.tsx", import.meta.url), "utf8");
const HOME = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const FINDER = readFileSync(new URL("../components/FindMyWireSelector.tsx", import.meta.url), "utf8");
const CATALOG = readFileSync(new URL("../components/WireCatalog.tsx", import.meta.url), "utf8");
const STUMP = readFileSync(new URL("../app/wire/stump/page.tsx", import.meta.url), "utf8");
const HORIZONTAL_CARDS = readFileSync(new URL("../components/HorizontalCatalogCards.tsx", import.meta.url), "utf8");

const ICON_CASES = [
  ["VerticalBalerIcon", VerticalBalerIcon],
  ["HorizontalManualBalerIcon", HorizontalManualBalerIcon],
  ["HorizontalAutoTieBalerIcon", HorizontalAutoTieBalerIcon],
  ["SingleLoopTieIcon", SingleLoopTieIcon],
  ["BoxWireIcon", BoxWireIcon],
  ["StumpWireIcon", StumpWireIcon],
] as const;

describe("industrial SVG icon set", () => {
  it("exports six cohesive 24×24 currentColor line icons", () => {
    assert.match(ICONS, /viewBox="0 0 24 24"/);
    assert.match(ICONS, /stroke="currentColor"/);
    assert.match(ICONS, /strokeWidth=\{1\.75\}/);
    assert.match(ICONS, /strokeLinecap="square"/);
    for (const [name, Icon] of ICON_CASES) {
      const markup = renderToStaticMarkup(createElement(Icon, { size: 24 }));
      assert.match(markup, /viewBox="0 0 24 24"/, name);
      assert.match(markup, /stroke="currentColor"/, name);
      assert.match(markup, /stroke-width="1.75"/, name);
      assert.match(markup, /aria-hidden="true"/, name);
      assert.match(markup, /width="24"/, name);
      assert.doesNotMatch(markup, /<title>/, name);
    }
  });

  it("keeps decorative icons hidden from assistive tech unless a title is provided", () => {
    const titled = renderToStaticMarkup(createElement(VerticalBalerIcon, { title: "Vertical baler" }));
    assert.match(titled, /<title>Vertical baler<\/title>/);
    assert.match(titled, /role="img"/);
    assert.doesNotMatch(titled, /aria-hidden="true"/);
  });

  it("keeps the vertical baler and spool silhouettes readable at small sizes", () => {
    const vertical = renderToStaticMarkup(createElement(VerticalBalerIcon, { size: 20 }));
    const spool = renderToStaticMarkup(createElement(StumpWireIcon, { size: 20 }));
    assert.match(vertical, /width="20"/);
    assert.match(vertical, /y="1.25"/);
    assert.match(vertical, /height="7.5"/);
    assert.match(spool, /width="20"/);
    assert.match(spool, /M15 12h6.25/);
    assert.match(spool, /M4.25 4.75h12.5/);
    assert.match(spool, /M4.25 19.25h12.5/);
  });

  it("maps wire formats to the matching format icon", () => {
    const loop = renderToStaticMarkup(createElement(WireFormatIcon, { format: "single-loop" }));
    const box = renderToStaticMarkup(createElement(WireFormatIcon, { format: "box" }));
    const stump = renderToStaticMarkup(createElement(WireFormatIcon, { format: "stump" }));
    assert.notEqual(loop, box);
    assert.notEqual(box, stump);
    assert.notEqual(loop, stump);
  });
});

describe("proportional gauge line-weight scaling", () => {
  it("makes lower gauge numbers visibly thicker", () => {
    assert.ok(gaugeStrokeWidth(11) > gaugeStrokeWidth(12));
    assert.ok(gaugeStrokeWidth(12) > gaugeStrokeWidth(13));
    assert.ok(gaugeStrokeWidth(13) > gaugeStrokeWidth(14));
    assert.ok(gaugeStrokeWidth(14) > gaugeStrokeWidth(15));
    assert.ok(gaugeBarDisplayPx(12) > gaugeBarDisplayPx(13));
    assert.ok(gaugeBarDisplayPx(13) > gaugeBarDisplayPx(14));
    assert.ok(gaugeBarDisplayPx(14) > gaugeBarDisplayPx(15));
    assert.ok(gaugeBarDisplayPx(12) > gaugeBarDisplayPx(12.5));
    assert.ok(gaugeBarDisplayPx(12.5) > gaugeBarDisplayPx(13));
    assert.ok(gaugeBarDisplayPx(13) > gaugeBarDisplayPx(13.5));
    assert.ok(gaugeBarDisplayPx(13.5) > gaugeBarDisplayPx(14));
    assert.equal(gaugeStrokeWidth(15), 1);
    assert.equal(gaugeStrokeWidth(14), 1.5);
    assert.equal(gaugeStrokeWidth(13), 2.25);
    assert.equal(gaugeStrokeWidth(12), 3);
    assert.equal(gaugeStrokeWidth(11), 4);
  });

  it("interpolates half gauges between neighboring whole gauges", () => {
    assert.ok(gaugeStrokeWidth(12) > gaugeStrokeWidth(12.5));
    assert.ok(gaugeStrokeWidth(12.5) > gaugeStrokeWidth(13));
    assert.ok(gaugeStrokeWidth(13) > gaugeStrokeWidth(13.5));
    assert.ok(gaugeStrokeWidth(13.5) > gaugeStrokeWidth(14));
    assert.ok(gaugeStrokeWidth(14) > gaugeStrokeWidth(14.5));
    assert.ok(gaugeStrokeWidth(14.5) > gaugeStrokeWidth(15));
  });

  it("renders a numeric GA label beside a stroke that matches the scaling table", () => {
    const twelve = renderToStaticMarkup(createElement(WireGaugeIndicator, { gauge: 12 }));
    const fourteen = renderToStaticMarkup(createElement(WireGaugeIndicator, { gauge: 14 }));
    assert.match(twelve, /12 GA/);
    assert.match(fourteen, /14 GA/);
    assert.match(twelve, /data-gauge-stroke="3"/);
    assert.match(fourteen, /data-gauge-stroke="1.5"/);
    assert.match(twelve, /height:4px/);
    assert.match(fourteen, /height:2px/);
    assert.match(twelve, /lower gauge is thicker wire/);
    assert.equal(formatGaugeMark(12.5), "12.5 GA");
    assert.equal(parsePrimaryGauge("14 ga for standard OCC"), 14);
  });
});

describe("storefront icon placement", () => {
  it("wires baler and format icons into the homepage calculator and shop-by-baler cards", () => {
    assert.match(CALCULATOR, /VerticalBalerIcon/);
    assert.match(CALCULATOR, /HorizontalManualBalerIcon/);
    assert.match(CALCULATOR, /HorizontalAutoTieBalerIcon/);
    assert.match(CALCULATOR, /WireFormatIcon/);
    assert.match(CALCULATOR, /WireGaugeIndicator/);
    assert.match(HOME, /VerticalBalerIcon/);
    assert.match(HOME, /HorizontalAutoTieBalerIcon/);
    assert.match(HOME, /Shop by baler/);
  });

  it("keeps catalog, finder, and stump pages on the same icon system", () => {
    assert.match(FINDER, /VerticalBalerIcon/);
    assert.match(FINDER, /HorizontalManualBalerIcon/);
    assert.match(FINDER, /WireGaugeIndicator/);
    assert.match(CATALOG, /WireGaugeIndicator/);
    assert.match(STUMP, /HorizontalAutoTieBalerIcon/);
    assert.match(HORIZONTAL_CARDS, /StumpWireIcon/);
    assert.match(HORIZONTAL_CARDS, /BoxWireIcon/);
    assert.match(HORIZONTAL_CARDS, /WireGaugeIndicator/);
    assert.doesNotMatch(CALCULATOR, /rounded-full/);
    assert.doesNotMatch(FINDER, /rounded-full/);
  });
});
