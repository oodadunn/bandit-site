import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BACE_VERTICALS,
  CRAM_A_LOT_VERTICALS,
  MAX_PAK_VERTICALS,
  OEM_48X30,
  OEM_60X30,
  OEM_72X30,
  OEM_SKU_MAP,
  PTR_VERTICALS,
} from "../lib/oem-compatibility";
import { getWireSku } from "../lib/wire-catalog";

const EXPECTED = [
  {
    models: "MP48HD-10",
    baleSize: '30" × 48" × 48"',
    baleWeight: "Up to 900 lbs",
    ramForce: "62,203 lbs",
    horsepower: "10 hp",
    tieSlots: "4",
  },
  {
    models: "MP48HD-15",
    baleSize: '30" × 48" × 48"',
    baleWeight: "Up to 1,000 lbs",
    ramForce: "66,444 lbs",
    horsepower: "15 hp",
    tieSlots: "4",
  },
  {
    models: "MP4820-66-7",
    baleSize: '30" × 48" × 48"',
    baleWeight: "Up to 1,100 lbs",
    ramForce: "90,438 lbs",
    horsepower: "20 hp (high-density)",
    tieSlots: "4–5",
  },
  {
    models: "MP60HD-10",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,000 lbs",
    ramForce: "62,203 lbs",
    horsepower: "10 hp",
    tieSlots: "4–5",
  },
  {
    models: "MP60HD-15",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,100 lbs",
    ramForce: "66,444 lbs",
    horsepower: "15 hp",
    tieSlots: "4–5",
  },
  {
    models: "MP6020-66-7",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,200 lbs",
    ramForce: "90,438 lbs",
    horsepower: "20 hp (high-density)",
    tieSlots: "5",
  },
  {
    models: "MP6020-52-8",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,300 lbs",
    ramForce: "118,124 lbs",
    horsepower: "20 hp (ultra high-density)",
    tieSlots: "5",
  },
  {
    models: "MP7230",
    baleSize: '30" × 48" × 72"',
    baleWeight: "Up to 1,100 lbs",
    ramForce: "66,444 lbs",
    horsepower: "15 hp",
    tieSlots: "5–6",
  },
  {
    models: "MP7242 (extra-deep)",
    baleSize: '42" × 48" × 72"',
    baleWeight: "Up to 1,350 lbs",
    ramForce: "90,438 lbs",
    horsepower: "20 hp",
    tieSlots: "5–6",
  },
] as const;

test("Max-Pak vertical rows match the official brochure models, sizes, weights, and ram force", () => {
  assert.equal(MAX_PAK_VERTICALS.length, EXPECTED.length);
  for (const expected of EXPECTED) {
    const row = MAX_PAK_VERTICALS.find((item) => item.models === expected.models);
    assert.ok(row, `missing ${expected.models}`);
    assert.equal(row.manufacturer, "Max-Pak");
    assert.equal(row.baleSize, expected.baleSize);
    assert.equal(row.baleWeight, expected.baleWeight);
    assert.equal(row.ramForce, expected.ramForce);
    assert.equal(row.horsepower, expected.horsepower);
    assert.equal(row.tieSlots, expected.tieSlots);
    assert.match(row.recommendedWire, /single-direction/);
    assert.doesNotMatch(row.recommendedWire, /bidirectional|cross-tied/i);
  }
});

test("Max-Pak order SKUs exist in the catalog", () => {
  for (const row of MAX_PAK_VERTICALS) {
    assert.ok(row.orderSkus?.length, `${row.models} is missing order SKUs`);
    for (const sku of row.orderSkus ?? []) {
      assert.ok(getWireSku(sku), `unknown catalog SKU ${sku} on ${row.models}`);
    }
  }
});

test("MP7242 recommends 15–16 ft ties and 48 in models stay on 13–14 ft", () => {
  const extraDeep = OEM_72X30.find((row) => row.models.includes("MP7242"));
  assert.ok(extraDeep);
  assert.match(extraDeep.recommendedWire, /15–16 ft/);
  assert.match(extraDeep.recommendedWire, /14 ft wire is too short/);
  for (const row of OEM_48X30) {
    assert.match(row.recommendedWire, /13–14 ft/);
  }
  for (const row of OEM_60X30.filter((item) => item.manufacturer === "Max-Pak")) {
    assert.match(row.recommendedWire, /14 ft/);
  }
});

test("OEM SKU map lists exact Max-Pak model numbers", () => {
  const joined = OEM_SKU_MAP.map((row) => row.models).join(" ");
  for (const model of ["MP48HD-10", "MP48HD-15", "MP4820-66-7", "MP60HD-10", "MP60HD-15", "MP6020-66-7", "MP6020-52-8", "MP7230", "MP7242"]) {
    assert.match(joined, new RegExp(model));
  }
});

test("BACE, Cram-A-Lot, and PTR compatibility rows use real published model names", () => {
  const baceModels = BACE_VERTICALS.map((row) => row.models).join(" ");
  assert.match(baceModels, /V63HD/);
  assert.match(baceModels, /V63XHD/);
  assert.match(baceModels, /V73HD/);
  assert.doesNotMatch(baceModels, /V72HD/);
  assert.doesNotMatch(baceModels, /V63-865/);

  const cramModels = CRAM_A_LOT_VERTICALS.map((row) => row.models).join(" ");
  assert.match(cramModels, /VB-60/);
  assert.match(cramModels, /VB-72/);
  assert.doesNotMatch(cramModels, /VB-60HD|VB-72HD/);

  const ptrModels = PTR_VERTICALS.map((row) => row.models).join(" ");
  assert.match(ptrModels, /2300HD/);
  assert.match(ptrModels, /3400HD/);
  assert.match(ptrModels, /5000HD/);
});

test("non-brochure OEM wire guidance is labeled and stays single-direction", () => {
  for (const row of [...BACE_VERTICALS, ...CRAM_A_LOT_VERTICALS, ...PTR_VERTICALS]) {
    assert.ok(row.guidanceNote, `${row.manufacturer} ${row.models} needs a guidance note`);
    assert.match(row.recommendedWire, /one direction only|single-direction/);
    assert.doesNotMatch(row.recommendedWire, /bidirectional|cross-hatch|cross-tied/i);
    for (const sku of row.orderSkus ?? []) {
      assert.ok(getWireSku(sku), `unknown catalog SKU ${sku} on ${row.models}`);
    }
  }
});

test("standard 60x30 rows recommend 14 ft ties", () => {
  for (const row of OEM_60X30) {
    assert.match(row.recommendedWire, /14 ft/);
  }
});
