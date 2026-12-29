import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getLineSpecs } from "../lib/rfq-pallet";

describe("RFQ pallet-fill calculations", () => {
  it("uses verified catalog counts for single-loop ties and offers a fill snap", () => {
    const partial = getLineSpecs({
      wireType: "Single-Loop Ties",
      gauge: "14 GA",
      finish: "Galvanized",
      sizeSpec: "14 ft",
      unit: "Bundles (250)",
      qty: 30,
    });
    assert.equal(partial.fullPalletQty, 50);
    assert.equal(partial.fullPalletLabel, "50 bdls / pallet (verified)");
    assert.match(partial.palletFillText, /30\/50/);
    assert.equal(partial.snapQty, 50);
    assert.equal(partial.snapLabel, "Fill to 50");
    assert.equal(partial.priceBasis, "$ / lb");
    assert.equal(partial.billingUnits, 30 * 62);

    const full = getLineSpecs({
      wireType: "Single-Loop Ties",
      gauge: "14 GA",
      finish: "Galvanized",
      sizeSpec: "14 ft",
      unit: "Bundles (250)",
      qty: 50,
    });
    assert.match(full.palletFillText, /1 full pallet \(100%/);
    assert.equal(full.snapQty, undefined);
  });

  it("fills 100 lb box wire to 36 cartons and 50 lb box wire to 45 cartons", () => {
    const box100 = getLineSpecs({
      wireType: "Auto-Tie Box Wire",
      gauge: "11 GA",
      finish: "Black Annealed",
      sizeSpec: "100 lb Cartons (36/skid)",
      unit: "Cartons",
      qty: 24,
    });
    assert.equal(box100.fullPalletQty, 36);
    assert.equal(box100.snapQty, 36);
    assert.equal(box100.snapLabel, "Fill to 36");
    assert.equal(box100.priceBasis, "$ / 100# ctn");
    assert.equal(box100.billingUnits, 24);

    const box50 = getLineSpecs({
      wireType: "Auto-Tie Box Wire",
      gauge: "12 GA",
      finish: "Black Annealed",
      sizeSpec: "50 lb Cartons (45/skid)",
      unit: "Cartons",
      qty: 45,
    });
    assert.equal(box50.fullPalletQty, 45);
    assert.match(box50.palletFillText, /1 full pallet \(100%\)/);
  });

  it("treats tall stem as 1 spool per pallet with 12 / 24 truck snaps", () => {
    const six = getLineSpecs({
      wireType: "Stand / Tall Stem",
      gauge: "10 GA",
      finish: "Black Annealed",
      sizeSpec: "~1,800 lb Tall Stem",
      unit: "Spools",
      qty: 6,
    });
    assert.equal(six.fullPalletQty, 1);
    assert.equal(six.fullPalletLabel, "1 spool / pallet (12 half-TL · 24 TL)");
    assert.equal(six.snapQty, 12);
    assert.equal(six.snapLabel, "Bump to 12");
    assert.equal(six.grossLb, 6 * 1800);
    assert.equal(six.priceBasis, "$ / CWT");

    const twelve = getLineSpecs({
      wireType: "Stand / Tall Stem",
      gauge: "10 GA",
      finish: "Black Annealed",
      sizeSpec: "~1,800 lb Tall Stem",
      unit: "Spools",
      qty: 12,
    });
    assert.equal(twelve.snapQty, 24);
    assert.equal(twelve.snapLabel, "Bump to 24");
  });
});
