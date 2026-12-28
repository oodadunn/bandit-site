import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const HOME = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const CSS = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const FINDER = readFileSync(new URL("../components/FindMyWireSelector.tsx", import.meta.url), "utf8");
const CALCULATOR = readFileSync(new URL("../components/HomeWireCalculator.tsx", import.meta.url), "utf8");
const CATALOG = readFileSync(new URL("../components/WireCatalog.tsx", import.meta.url), "utf8");
const FOOTER = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");

describe("storefront UX polish", () => {
  it("drops the redundant hero Bandit Wire oval and keeps the live hero photo treatment", () => {
    assert.doesNotMatch(HOME, /badge-green[^>]*>\s*Bandit Wire/);
    assert.doesNotMatch(HOME, />Bandit Wire</);
    assert.match(HOME, /hero-baler-wire-editorial|BANDIT_PHOTOS\.hero/);
    assert.match(HOME, /via-\[var\(--bg-primary\)\]\/88/);
    assert.match(HOME, /object-\[72%_center\]/);
    assert.match(HOME, /hero-kenburns/);
    assert.match(HOME, /hero-enter/);
  });

  it("restyles badge-green as an industrial eyebrow instead of a pastel oval", () => {
    const badgeBlock = CSS.match(/\.badge-green \{[\s\S]*?\n  \}/)?.[0] ?? "";
    assert.match(badgeBlock, /uppercase tracking-\[0\.18em\]/);
    assert.match(CSS, /\.badge-green::before/);
    assert.doesNotMatch(badgeBlock, /rounded-full/);
    assert.match(CSS, /prefers-reduced-motion: reduce/);
  });

  it("keeps buyer-flow selectors on rounded rectangular chips", () => {
    assert.doesNotMatch(FINDER, /rounded-full/);
    assert.match(FINDER, /selector-chip/);
    assert.doesNotMatch(CALCULATOR, /rounded-full/);
    assert.match(CALCULATOR, /selector-chip/);
    assert.match(CALCULATOR, /choice-tile/);
    assert.doesNotMatch(CATALOG, /rounded-full/);
    assert.doesNotMatch(FOOTER, /rounded-full[\s\S]{0,80}Nationwide wire supply/);
  });
});
