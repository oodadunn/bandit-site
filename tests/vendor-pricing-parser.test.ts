import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseVendorSubmission, parseVendorTable, parseVendorText, parseCsv } from "../lib/vendor-pricing-parser";
import { writeSimpleXlsx } from "../lib/xlsx-lite";

describe("vendor pricing parser", () => {
  it("parses plain-text full pallet and under-pallet rates with an effective date", () => {
    const parsed = parseVendorText("Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027");
    assert.equal(parsed.fullPalletPerLb, 1.36);
    assert.equal(parsed.underPalletPerLb, 1.46);
    assert.equal(parsed.effectiveDate, "2027-01-15");
  });

  it("parses a $2/cwt increase as $0.02/lb", () => {
    const parsed = parseVendorText("We just received word that there will be a $2/cwt increase. Please see pricing effective 12.7.2026.");
    assert.equal(parsed.cwtIncrease, 0.02);
    assert.equal(parsed.effectiveDate, "2026-12-07");
  });

  it("parses vendor CSV sheets and SKU rows", () => {
    const csv = [
      "Price / LB 1.32",
      "Full pallet Quantity- $1.32/ LB PLUS FREIGHT",
      "Less than Pallet $1.42/ LB PLUS FREIGHT",
      "part_number,generic,type,description,weight_lb,full_pallet_price_usd,less_than_pallet_price_usd,bundles_per_gaylord",
      "1414GV250,14ga,GV,14 ft,62,81.84,88.04,50",
      "1414GV125,14ga,GV,14 ft,31,40.92,44.02,80",
    ].join("\n");
    const parsed = parseVendorSubmission({ text: csv });
    assert.equal(parsed.fullPalletPerLb, 1.32);
    assert.equal(parsed.underPalletPerLb, 1.42);
    assert.equal(parsed.skuOverrides["BW-SL-14GV-14F-250"]?.fullPalletPriceUsd, 81.84);
    assert.equal(parsed.skuOverrides["BW-SL-14GV-14F-125"]?.weightLb, 31);
  });

  it("parses an XLSX workbook in the vendor sheet layout", () => {
    const xlsx = writeSimpleXlsx([
      ["Price / LB 1.32"],
      ["Full pallet Quantity- $1.32/ LB PLUS FREIGHT"],
      ["Less than Pallet $1.42/ LB PLUS FREIGHT"],
      ["part_number", "weight_lb", "full_pallet_price_usd", "less_than_pallet_price_usd"],
      ["1314GV250", "56.9", "75.108", "80.798"],
    ]);
    const parsed = parseVendorSubmission({
      attachments: [{ filename: "rates.xlsx", content: xlsx }],
    });
    assert.equal(parsed.fullPalletPerLb, 1.32);
    assert.equal(parsed.underPalletPerLb, 1.42);
    assert.equal(parsed.skuOverrides["BW-SL-14GV-13F-250"]?.fullPalletPriceUsd, 75.108);
  });

  it("reads CSV quoted cells", () => {
    const rows = parseCsv('part_number,description\n1414GV250,"14 ft, 250/bundle"\n');
    assert.equal(rows[1][1], "14 ft, 250/bundle");
    const table = parseVendorTable(rows);
    assert.ok(table.skuOverrides["BW-SL-14GV-14F-250"]);
  });
});
