import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import robots from "../app/robots";
import { BRAND } from "../lib/brand";
import { GUIDES } from "../lib/education";
import {
  chooseWireHowToJsonLd,
  organizationJsonLd,
  productOfferJsonLd,
} from "../lib/jsonld";

const PUBLIC_SURFACES = [
  "app/llms.txt/route.ts",
  "app/llms-full.txt/route.ts",
  "app/llm-info/page.tsx",
  "app/layout.tsx",
  "app/page.tsx",
  "app/contact/page.tsx",
  "app/about/page.tsx",
  "components/Footer.tsx",
  "lib/brand.ts",
  "lib/jsonld.ts",
  "lib/oem-compatibility.ts",
  "lib/education.ts",
  "lib/seo-pages.ts",
  "lib/gauge-specs.ts",
  "app/service-area/page.tsx",
  "app/delivery/page.tsx",
  "app/industries/page.tsx",
];

const FORBIDDEN = [
  /Amanda Darnold/i,
  /American Baling Products/i,
  /wholesale cost/i,
  /margin percentage/i,
  /\$\/lb/i,
  /per lb/i,
  /Hattiesburg/i,
  /Woodland Hills/i,
  /jason@oodaloli\.com/i,
  /601-447-7987/,
];

describe("technical SEO and agentic search files", () => {
  it("allows the required crawlers and blocks admin and api", () => {
    const config = robots();
    const rules = Array.isArray(config.rules) ? config.rules : [config.rules];
    const agents = rules.map((rule) => rule.userAgent).flat();
    for (const agent of ["Googlebot", "OAI-SearchBot", "GPTBot", "PerplexityBot", "ClaudeBot"]) {
      assert.ok(agents.includes(agent), `missing ${agent}`);
    }
    for (const rule of rules) {
      const disallow = Array.isArray(rule.disallow) ? rule.disallow : [rule.disallow];
      assert.ok(disallow.some((path) => path === "/admin" || path === "/admin/"));
      assert.ok(disallow.some((path) => path === "/api" || path === "/api/"));
      assert.ok(disallow.some((path) => path === "/vendor$" || path === "/vendor/"));
      assert.ok(!disallow.includes("/vendor"));
      assert.ok(!disallow.includes("/vendors"));
    }
    assert.equal(config.sitemap, "https://www.banditwire.com/sitemap.xml");
  });

  it("keeps the canonical host on www.banditwire.com", () => {
    assert.equal(BRAND.siteUrl, "https://www.banditwire.com");
    const sitemap = readFileSync(new URL("../app/sitemap.ts", import.meta.url), "utf8");
    assert.match(sitemap, /BRAND\.siteUrl/);
    assert.match(sitemap, /\/faq/);
    assert.match(sitemap, /\/llms-full\.txt/);
    assert.match(sitemap, /SEO_PAGES/);
    assert.match(sitemap, /baler-repair-request-checklist/);
    assert.doesNotMatch(sitemap, /new Date\(\)/);
    assert.doesNotMatch(sitemap, /\/reorder/);
    assert.doesNotMatch(sitemap, /\/get-it-handled/);
    assert.doesNotMatch(sitemap, /banditrecycling\.com/);
    for (const guide of GUIDES) {
      assert.ok(guide.href.startsWith("/"));
    }
  });

  it("publishes citation-ready company and ordering facts", () => {
    const llms = readFileSync(new URL("../app/llms.txt/route.ts", import.meta.url), "utf8");
    const full = readFileSync(new URL("../app/llms-full.txt/route.ts", import.meta.url), "utf8");
    for (const source of [llms, full]) {
      assert.match(source, /Ships Nationwide from Regional Warehouses/);
      assert.doesNotMatch(source, /Hattiesburg/i);
      assert.match(source, /5-bundle minimum/);
      assert.match(source, /before freight/);
      assert.match(source, /freight-included quote/);
      assert.match(source, /Tax-exempt|tax-exempt/);
      assert.match(source, /1 week before every shipment/);
      assert.match(source, /BACE/);
      assert.match(source, /Cram-A-Lot/);
      assert.match(source, /PTR/);
      assert.match(source, /one direction only/);
    }
    assert.match(full, /V63HD/);
    assert.match(full, /5000HD/);
    assert.match(full, /VB-60/);
  });

  it("keeps confidential supplier and per-pound language off public surfaces", () => {
    for (const file of PUBLIC_SURFACES) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern, `${file} matched ${pattern}`);
      }
    }
  });
});

describe("JSON-LD helpers", () => {
  it("emits a nationwide Organization record without a city or street address", () => {
    const org = organizationJsonLd();
    const serialized = JSON.stringify(org);
    assert.equal(org["@type"], "Organization");
    assert.equal(org.areaServed, "United States");
    assert.equal(org.address.addressCountry, "US");
    assert.equal("streetAddress" in org.address, false);
    assert.equal("addressLocality" in org.address, false);
    assert.doesNotMatch(serialized, /Hattiesburg|Woodland Hills|39402/i);
    assert.equal(org.url, "https://www.banditwire.com");
  });

  it("prices products by bundle and pallet, never per pound", () => {
    const product = productOfferJsonLd({
      name: "14 ft × 14 ga galvanized single-loop bale ties",
      sku: "BW-SL-14GV-14F-125",
      description: "Published prices are per bundle and per full pallet.",
      image: "/wire/single-tie-approved.png",
      url: "https://www.banditwire.com/wire/products/BW-SL-14GV-14F-125",
      bundlePrice: "57.00",
      palletPrice: "52.80",
    });
    const serialized = JSON.stringify(product);
    assert.equal(product["@type"], "Product");
    assert.match(serialized, /bundle/);
    assert.doesNotMatch(serialized, /\/lb|per pound/i);
  });

  it("describes single-direction tie-slot guidance in the HowTo", () => {
    const howTo = chooseWireHowToJsonLd();
    const serialized = JSON.stringify(howTo);
    assert.equal(howTo["@type"], "HowTo");
    assert.match(serialized, /every tie slot/i);
    assert.match(serialized, /3–6/);
    assert.match(serialized, /5–6/);
    assert.match(serialized, /one direction only/);
    assert.doesNotMatch(serialized, /4–5 strands/);
  });
});
