import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { buildCartHandlingUnits, LIFTGATE_WEIGHT_LIMIT_LB } from "../lib/freight/packaging";
import {
  DEFAULT_WIRE_PACKAGING_SPECS,
  PACKAGING_FAMILIES,
  type PackagingFamily,
  type WirePackagingSpec,
} from "../lib/freight/packaging-specs";
import { getWireSku } from "../lib/wire-catalog";

const MIGRATION = readFileSync(new URL("../supabase/migrations/20261228_priority1_freight.sql", import.meta.url), "utf8");

function verifiedSpecs(
  overrides: Partial<Record<PackagingFamily, Partial<WirePackagingSpec>>> = {}
): Record<PackagingFamily, WirePackagingSpec> {
  const base: WirePackagingSpec = {
    family: "single_loop_coiled_pallet",
    pallet_length_in: 48,
    pallet_width_in: 40,
    pallet_height_in: 48,
    pallet_tare_lb: 45,
    units_per_pallet: null,
    packaging_type: "Pallet",
    freight_class: "70",
    nmfc_item_code: "12345",
    nmfc_sub_code: "01",
    is_stackable: false,
    verified: true,
    notes: "Test fixture only",
    updated_at: null,
  };
  return Object.fromEntries(
    PACKAGING_FAMILIES.map((family) => [
      family,
      { ...base, family, ...(overrides[family] ?? {}) },
    ])
  ) as Record<PackagingFamily, WirePackagingSpec>;
}

describe("wire packaging migration", () => {
  it("seeds single-loop families as unverified and box / stem families with verified mill specs", () => {
    const unverified = PACKAGING_FAMILIES.filter(
      (family) => family !== "box_wire_pallet" && family !== "box_wire_50_pallet" && family !== "stump_wire_pallet"
    );
    for (const family of unverified) {
      assert.match(MIGRATION, new RegExp(`'${family}'`));
      assert.equal(DEFAULT_WIRE_PACKAGING_SPECS[family].verified, false);
      assert.equal(DEFAULT_WIRE_PACKAGING_SPECS[family].pallet_length_in, null);
      assert.equal(DEFAULT_WIRE_PACKAGING_SPECS[family].pallet_tare_lb, null);
      assert.equal(DEFAULT_WIRE_PACKAGING_SPECS[family].freight_class, null);
      assert.equal(DEFAULT_WIRE_PACKAGING_SPECS[family].nmfc_item_code, null);
    }
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.box_wire_pallet.verified, true);
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.box_wire_pallet.units_per_pallet, 36);
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.box_wire_pallet.pallet_tare_lb, 120);
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.box_wire_pallet.nmfc_item_code, "107480");
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.box_wire_50_pallet.units_per_pallet, 45);
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.stump_wire_pallet.nmfc_item_code, "107220");
    assert.equal(DEFAULT_WIRE_PACKAGING_SPECS.stump_wire_pallet.freight_class, "50");
    assert.match(MIGRATION, /verified\s+BOOLEAN NOT NULL DEFAULT false/);
    assert.doesNotMatch(MIGRATION, /pallet_length_in\s+NUMERIC NOT NULL/);
  });
});

describe("cart-to-pallet builder", () => {
  it("splits a full gaylord quantity into coiled pallets using bundlesPerGaylord", () => {
    const sku = getWireSku("BW-SL-14GV-14F-250");
    assert.ok(sku?.bundlesPerGaylord);
    const result = buildCartHandlingUnits(
      [{ sku: "BW-SL-14GV-14F-250", quantity: sku!.bundlesPerGaylord! * 2 }],
      { specs: verifiedSpecs() }
    );
    assert.equal(result.handlingUnits.length, 2);
    assert.equal(result.handlingUnits[0]?.family, "single_loop_coiled_pallet");
    assert.equal(result.handlingUnits[0]?.pieces, sku!.bundlesPerGaylord);
    const wire = sku!.bundlesPerGaylord! * sku!.weightLb;
    assert.equal(result.handlingUnits[0]?.wireWeightLb, wire);
    assert.equal(result.handlingUnits[0]?.totalWeightLb, wire + 45);
    assert.equal(result.readyToRate, true);
    assert.equal(result.items.length, 2);
    assert.equal(result.items[0]?.totalWeight, wire + 45);
  });

  it("packs leftover bundles as a partial single-loop handling unit", () => {
    const sku = getWireSku("BW-SL-14GV-14F-125");
    assert.ok(sku?.bundlesPerGaylord);
    const quantity = sku!.bundlesPerGaylord! + 5;
    const result = buildCartHandlingUnits([{ sku: "BW-SL-14GV-14F-125", quantity }], { specs: verifiedSpecs() });
    assert.equal(result.handlingUnits.length, 2);
    assert.equal(result.handlingUnits[0]?.family, "single_loop_coiled_pallet");
    assert.equal(result.handlingUnits[1]?.family, "single_loop_partial");
    assert.equal(result.handlingUnits[1]?.pieces, 5);
    assert.equal(result.handlingUnits[1]?.wireWeightLb, 5 * sku!.weightLb);
  });

  it("combines mixed-SKU remainders onto one partial pallet and keeps straight bundles in their own family", () => {
    const coiled = getWireSku("BW-SL-14GV-14F-125");
    const other = getWireSku("BW-SL-12GV-11F-125");
    assert.ok(coiled?.bundlesPerGaylord && other?.bundlesPerGaylord);
    const result = buildCartHandlingUnits(
      [
        { sku: "BW-SL-14GV-14F-125", quantity: coiled!.bundlesPerGaylord! + 5 },
        { sku: "BW-SL-12GV-11F-125", quantity: 6 },
        { sku: "BW-SL-15GV-7F-500", quantity: 5 },
        { sku: "BW-BX-12BA-100", quantity: 3 },
        { sku: "BW-ST-12HT-1800", quantity: 2 },
      ],
      { specs: verifiedSpecs({ box_wire_pallet: { units_per_pallet: 10 }, stump_wire_pallet: { units_per_pallet: 1 } }) }
    );
    const families = result.handlingUnits.map((unit) => unit.family);
    assert.ok(families.includes("single_loop_coiled_pallet"));
    assert.ok(families.includes("single_loop_partial"));
    assert.ok(families.includes("single_loop_straight"));
    assert.ok(families.includes("box_wire_pallet"));
    assert.equal(families.filter((family) => family === "stump_wire_pallet").length, 2);
    const partial = result.handlingUnits.find((unit) => unit.family === "single_loop_partial");
    assert.deepEqual(partial?.skus.map((row) => row.sku).sort(), ["BW-SL-12GV-11F-125", "BW-SL-14GV-14F-125"]);
    const straight = result.handlingUnits.find((unit) => unit.family === "single_loop_straight");
    assert.equal(straight?.skus[0]?.sku, "BW-SL-15GV-7F-500");
    const box = result.handlingUnits.find((unit) => unit.family === "box_wire_pallet");
    assert.equal(box?.wireWeightLb, 300);
  });

  it("flags liftgate handling units over 2,500 lb", () => {
    const sku = getWireSku("BW-SL-14GV-14F-250");
    assert.ok(sku?.bundlesPerGaylord);
    const result = buildCartHandlingUnits(
      [{ sku: "BW-SL-14GV-14F-250", quantity: sku!.bundlesPerGaylord! }],
      { specs: verifiedSpecs(), liftgate: true }
    );
    assert.ok((result.handlingUnits[0]?.totalWeightLb ?? 0) > LIFTGATE_WEIGHT_LIMIT_LB);
    assert.equal(result.liftgateOverLimit, true);
    assert.ok(result.issues.some((issue) => issue.code === "LIFTGATE_OVERWEIGHT"));
  });

  it("returns structured errors when pallet dimensions, tare, or freight class are missing", () => {
    const result = buildCartHandlingUnits([{ sku: "BW-SL-14GV-14F-125", quantity: 80 }]);
    assert.equal(result.readyToRate, false);
    assert.equal(result.items.length, 0);
    assert.ok(result.issues.some((issue) => issue.code === "MISSING_DIMENSIONS"));
    assert.ok(result.issues.some((issue) => issue.code === "MISSING_TARE"));
    assert.ok(result.issues.some((issue) => issue.code === "MISSING_FREIGHT_CLASS"));
    assert.ok(result.issues.some((issue) => issue.code === "UNVERIFIED_SPEC"));
    assert.equal(result.handlingUnits[0]?.wireWeightLb, 80 * (getWireSku("BW-SL-14GV-14F-125")?.weightLb ?? 0));
  });
});
