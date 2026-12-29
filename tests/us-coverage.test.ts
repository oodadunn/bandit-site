import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  US_COVERAGE_STATES,
  buildQuotePrefillHref,
  parseQuotePrefillParams,
  resolveCoverageQuery,
  stateFromZip,
} from "../lib/us-coverage";
import { US_STATE_PATHS } from "../lib/us-state-paths";

const HOME = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
const MAP = readFileSync(new URL("../components/NationwideCoverageMap.tsx", import.meta.url), "utf8");
const QUOTE_PAGE = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");

const FORBIDDEN = [
  /Hattiesburg/i,
  /jason@oodaloli\.com/i,
  /wholesale/i,
  /\$\/lb/i,
  /American Baling/i,
];

describe("ZIP and state coverage lookup", () => {
  it("resolves Northeast ZIPs that keep a leading zero", () => {
    assert.equal(stateFromZip("02108")?.code, "MA");
    assert.equal(stateFromZip("02840")?.code, "RI");
    assert.equal(stateFromZip("03101")?.code, "NH");
    assert.equal(stateFromZip("04101")?.code, "ME");
    assert.equal(stateFromZip("05401")?.code, "VT");
    assert.equal(stateFromZip("06103")?.code, "CT");
    assert.equal(stateFromZip("07102")?.code, "NJ");
    assert.equal(resolveCoverageQuery("02108").ok && resolveCoverageQuery("02108").state.code, "MA");
  });

  it("resolves Alaska, Hawaii, DC, and ZIP+4 values", () => {
    assert.equal(stateFromZip("99501")?.code, "AK");
    assert.equal(stateFromZip("96701")?.code, "HI");
    assert.equal(stateFromZip("96813")?.code, "HI");
    assert.equal(stateFromZip("20001")?.code, "DC");
    assert.equal(stateFromZip("20190")?.code, "VA");
    assert.equal(stateFromZip("75001-1234")?.code, "TX");
    assert.equal(stateFromZip("06390")?.code, "NY");
    assert.equal(stateFromZip("73301")?.code, "TX");
    assert.equal(stateFromZip("88510")?.code, "TX");
  });

  it("resolves full state names and 2-letter codes, including DC aliases", () => {
    assert.equal(resolveCoverageQuery("Mississippi").ok && resolveCoverageQuery("Mississippi").state.code, "MS");
    assert.equal(resolveCoverageQuery("ms").ok && resolveCoverageQuery("ms").state.code, "MS");
    assert.equal(resolveCoverageQuery("TX").ok && resolveCoverageQuery("TX").state.code, "TX");
    assert.equal(resolveCoverageQuery("texas").ok && resolveCoverageQuery("texas").state.code, "TX");
    assert.equal(resolveCoverageQuery("District of Columbia").ok && resolveCoverageQuery("District of Columbia").state.code, "DC");
    assert.equal(resolveCoverageQuery("Washington DC").ok && resolveCoverageQuery("Washington DC").state.code, "DC");
    assert.equal(resolveCoverageQuery("Washington").ok && resolveCoverageQuery("Washington").state.code, "WA");
  });

  it("rejects invalid, incomplete, military, and territory input", () => {
    assert.equal(resolveCoverageQuery("").ok, false);
    assert.equal(resolveCoverageQuery("ZZ").ok, false);
    assert.equal(resolveCoverageQuery("1234").ok, false);
    assert.equal(resolveCoverageQuery("00000").ok, false);
    assert.equal(resolveCoverageQuery("09001").ok, false);
    assert.equal(resolveCoverageQuery("96910").ok, false);
    assert.equal(resolveCoverageQuery("Puerto Rico").ok, false);
    assert.equal(stateFromZip("ABCDE"), null);
  });
});

describe("quote-link prefill URL generation", () => {
  it("builds /quote links with state and ZIP query params", () => {
    assert.equal(buildQuotePrefillHref({ state: "TX" }), "/quote?state=TX");
    assert.equal(buildQuotePrefillHref({ state: "Texas", zip: "75001" }), "/quote?state=TX&zip=75001");
    assert.equal(buildQuotePrefillHref({ zip: "02108" }), "/quote?state=MA&zip=02108");
    assert.equal(buildQuotePrefillHref({ state: "AK" }), "/quote?state=AK");
    assert.equal(buildQuotePrefillHref({}), "/quote");
    assert.equal(buildQuotePrefillHref({ state: "ZZ", zip: "12" }), "/quote");
  });

  it("parses quote page query params back into form prefill values", () => {
    assert.deepEqual(parseQuotePrefillParams({ state: "ms", zip: "39201" }), { state: "MS", zip: "39201" });
    assert.deepEqual(parseQuotePrefillParams({ zip: "99501" }), { state: "AK", zip: "99501" });
    assert.deepEqual(parseQuotePrefillParams({ state: "Ohio" }), { state: "OH", zip: "" });
    assert.deepEqual(parseQuotePrefillParams({ state: "ZZ", zip: "00000" }), { state: "", zip: "" });
  });
});

describe("nationwide coverage map section", () => {
  it("ships accurate 50-state + DC SVG geometry and homepage placement", () => {
    assert.equal(US_COVERAGE_STATES.length, 51);
    assert.equal(US_STATE_PATHS.length, 51);
    assert.ok(US_STATE_PATHS.every((path) => path.d.startsWith("M") && path.d.length > 40));
    assert.match(HOME, /NationwideCoverageMap/);
    assert.match(MAP, /aria-pressed/);
    assert.match(MAP, /aria-label/);
    assert.match(MAP, /US_STATE_PATHS/);
    assert.match(MAP, /Get a \{selected\.name\} delivered quote/);
    assert.doesNotMatch(MAP, /rounded-full/);
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(MAP, pattern);
      assert.doesNotMatch(HOME, pattern);
    }
  });

  it("wires /quote to accept state and ZIP prefill params", () => {
    assert.match(QUOTE_PAGE, /params\.state/);
    assert.match(QUOTE_PAGE, /params\.zip/);
    assert.match(QUOTE_PAGE, /initialState=\{params\.state\}/);
    assert.match(QUOTE_PAGE, /initialZip=\{params\.zip\}/);
    assert.match(QUOTE_BUILDER, /parseQuotePrefillParams/);
    assert.match(QUOTE_BUILDER, /delivery_state: prefill\.state/);
    assert.match(QUOTE_BUILDER, /delivery_zip: prefill\.zip/);
  });
});
