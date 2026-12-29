import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boxLineTotalDollars,
  horizontalRetailQuote,
  stemRetailTier,
} from "../lib/horizontal-retail";
import { BOX_WIRE, STUMP_SPOOLS } from "../lib/wire-catalog";
import { lineTotalForQuantity, priceForQuantity } from "../lib/pricing";
import { buildCartHandlingUnits } from "../lib/freight/packaging";

describe("horizontal retail pricing", () => {
  it("lists 10/11/12 ga box wire in 50 lb and 100 lb cartons", () => {
    assert.equal(BOX_WIRE.length, 6);
    assert.deepEqual(
      BOX_WIRE.map((box) => box.id),
      ["BW-BX-10BA-100", "BW-BX-11BA-100", "BW-BX-12BA-100", "BW-BX-10BA-50", "BW-BX-11BA-50", "BW-BX-12BA-50"]
    );
  });

  it("prices 100 lb and 50 lb cartons and full skids from published retail", () => {
    assert.equal(priceForQuantity("BW-BX-10BA-100", 1, null), 139.33);
    assert.equal(lineTotalForQuantity("BW-BX-11BA-100", 36, 36), 5016);
    assert.equal(boxLineTotalDollars(100, 37), 5155.33);
    assert.equal(priceForQuantity("BW-BX-12BA-50", 1, null), 79.57);
    assert.equal(lineTotalForQuantity("BW-BX-10BA-50", 45, 45), 3580.8);
  });

  it("prices black annealed stems by spool tier and keeps high-tensile quote on request", () => {
    assert.equal(stemRetailTier(1), "1-11");
    assert.equal(stemRetailTier(11), "1-11");
    assert.equal(stemRetailTier(12), "12");
    assert.equal(stemRetailTier(24), "24");
    assert.equal(priceForQuantity("BW-ST-11BA-1800", 1, null), 2215.2);
    assert.equal(priceForQuantity("BW-ST-10BA-1800", 12, null), 2143.2);
    assert.equal(priceForQuantity("BW-ST-10BA-1800", 24, null), 2076);
    assert.equal(horizontalRetailQuote("BW-ST-12HT-1800", 1)?.quoteOnRequest, true);
    assert.equal(priceForQuantity("BW-ST-11HT-1800", 2, null), null);
    assert.equal(STUMP_SPOOLS.filter((spool) => spool.finish === "Black Annealed").length, 2);
  });

  it("packs verified 100 lb, 50 lb, and stem handling units", () => {
    const hundred = buildCartHandlingUnits([{ sku: "BW-BX-10BA-100", quantity: 36 }]);
    assert.equal(hundred.handlingUnits[0]?.family, "box_wire_pallet");
    assert.equal(hundred.handlingUnits[0]?.totalWeightLb, 3720);
    assert.equal(hundred.readyToRate, true);

    const fifty = buildCartHandlingUnits([{ sku: "BW-BX-12BA-50", quantity: 45 }]);
    assert.equal(fifty.handlingUnits[0]?.family, "box_wire_50_pallet");
    assert.equal(fifty.handlingUnits[0]?.totalWeightLb, 2370);

    const stems = buildCartHandlingUnits([{ sku: "BW-ST-10BA-1800", quantity: 2 }]);
    assert.equal(stems.handlingUnits.length, 2);
    assert.equal(stems.handlingUnits[0]?.nmfcItemCode, "107220");
  });
});
