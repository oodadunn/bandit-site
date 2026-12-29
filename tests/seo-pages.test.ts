import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { SEO_PAGES, SEO_PAGE_PATHS } from "../lib/seo-pages";
import { PRIMARY_GAUGE_SPECS } from "../lib/gauge-specs";
import { oemBrandPathsForSku } from "../lib/oem-brand";

const REQUIRED_PATHS = [
  "/balers/max-pak",
  "/balers/marathon",
  "/balers/ptr",
  "/balers/cram-a-lot",
  "/balers/bace",
  "/wire/gauge/11-gauge",
  "/wire/gauge/12-gauge",
  "/wire/gauge/13-gauge",
  "/wire/gauge/14-gauge",
  "/industries",
  "/industries/grocery-retail",
  "/industries/distribution-centers",
  "/industries/material-recovery-facilities",
  "/industries/corrugated-box-plants",
  "/industries/scrap-and-plastics",
  "/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire",
  "/resources/bale-ties-vs-box-wire-vs-stump-wire",
  "/resources/baling-wire-for-plastic-bales",
  "/tools/baling-wire-cost-per-bale",
  "/delivery",
];

describe("SEO page registry", () => {
  it("ships the 20 requested high-intent pages", () => {
    assert.equal(SEO_PAGES.length, 20);
    assert.deepEqual([...SEO_PAGE_PATHS].sort(), [...REQUIRED_PATHS].sort());
    for (const page of SEO_PAGES) {
      assert.ok(page.directAnswer.length > 40, page.path);
      assert.ok(page.faqs.length > 0, page.path);
      assert.equal(page.lastModified, "2026-12-28");
    }
  });

  it("keeps doorway and unverified dispatch claims off public SEO copy", () => {
    const files = [
      "app/service-area/page.tsx",
      "app/service-area/[state]/page.tsx",
      "app/about/page.tsx",
      "app/services/page.tsx",
      "app/services/emergency-repair/page.tsx",
      "lib/seo-pages.ts",
    ];
    for (const file of files) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /24\/7 emergency/i, file);
      assert.doesNotMatch(source, /local technicians/i, file);
      assert.doesNotMatch(source, /Hattiesburg/i, file);
    }
  });

  it("labels gauge strength as typical and maps SKUs to brand pages", () => {
    assert.equal(PRIMARY_GAUGE_SPECS.length, 4);
    for (const spec of PRIMARY_GAUGE_SPECS) {
      assert.match(spec.typicalBreakStrengthLb, /about/);
    }
    const brands = oemBrandPathsForSku("BW-SL-14GV-14F-125").map((row) => row.href);
    assert.ok(brands.includes("/balers/max-pak"));
    assert.ok(brands.includes("/balers/ptr"));
  });
});
