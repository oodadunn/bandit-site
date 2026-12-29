import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, beforeEach } from "node:test";
import { WIRE_CATALOG } from "../lib/wire-catalog";
import { getVendorSku } from "../lib/bandit-sku";
import { writeSimpleXlsx } from "../lib/xlsx-lite";
import { parseVendorSubmission } from "../lib/vendor-pricing-parser";
import { retailFromCost } from "../lib/vendor-pricing-math";
import {
  normalizePricePerLb,
  parseGenericPriceSheet,
  parsePriceUnit,
  parseWireCode,
} from "../lib/vendor-price-sheet";
import { commitVendorPriceSheet, previewVendorPriceSheet } from "../lib/vendor-price-import";
import { resetVendorSkuPricesStoreForTests, listVendorSkuPrices } from "../lib/vendor-sku-prices-store";
import { listPublishedRetail, resetVendorPricingStoreForTests } from "../lib/vendor-pricing-store";
import { decideSubmission, ingestInboundEmail, setVendorPricingSendEmailForTests } from "../lib/vendor-pricing";
import { invalidatePublishedRetailCache } from "../lib/published-retail";

const ACCENT_FIXTURE = new URL("./fixtures/accent-wire-pricing-dec-2026.xlsx", import.meta.url);

function americanBalingSheet(): Buffer {
  const rows: string[][] = [
    ["AMERICAN BALING PRODUCTS", "Price / LB", "1.42", "", "", "", "", "Full pallet Quantity- $1.32/ LB PLUS FREIGHT"],
    ["", "", "", "", "", "", "", "Less than Pallet $1.42/ LB PLUS FREIGHT"],
    ["", "", "", "", "", "", "", "BOX WIRE (100 lb) $102.50/ BOX"],
    ["PART NUMBER", "GENERIC", "TYPE", "DESCRIPTION", "WEIGHT", "PRICE PER BUNDLE", "BUNDLES PER GAYLORD"],
  ];
  WIRE_CATALOG.forEach((product) => {
    rows.push([
      getVendorSku(product.sku, "american-baling") ?? product.sku,
      `${product.gaugeLabel}ga`,
      "GV",
      product.lengthLabel,
      String(product.weightLb),
      (product.weightLb * 1.42).toFixed(3),
      product.bundlesPerGaylord == null ? "Straight Bundle" : String(product.bundlesPerGaylord),
    ]);
  });
  return writeSimpleXlsx(rows, "1.4.2027");
}

describe("generic vendor price sheet parser", () => {
  it("treats /cwt as a unit price per 100 lb, not a delta", () => {
    assert.equal(parsePriceUnit("/cwt"), "/cwt");
    assert.equal(normalizePricePerLb({ price: 136.84, unit: "/cwt", weightLb: null, bundlesPerPallet: null }), 1.3684);
    assert.equal(normalizePricePerLb({ price: 2, unit: "/cwt", weightLb: null, bundlesPerPallet: null }), 0.02);
  });

  it("parses shorthand wire codes like 11x14x62 as reviewable suggestions", () => {
    const parsed = parseWireCode("11x14x62");
    assert.deepEqual(parsed, { gauge: 11, lengthFt: 14, piecesPerBundle: 62, source: "11x14x62" });
  });

  it("computes 25% gross margin as cost / 0.75", () => {
    assert.equal(retailFromCost(55.538873, 0.25), 55.538873 / 0.75);
    assert.equal(retailFromCost(1.3684, 0.25), 1.3684 / 0.75);
  });

  it("parses the attached Accent Wire December 2026 workbook", () => {
    const parsed = parseGenericPriceSheet({
      filename: "accent-wire-pricing-dec-2026.xlsx",
      content: readFileSync(ACCENT_FIXTURE),
    });
    assert.equal(parsed.layout, "generic");
    assert.equal(parsed.sheets[0]?.name, "Sheet1");
    assert.equal(parsed.rows.length, 13);
    assert.match(parsed.freightTerms || "", /plus freight for less than pallet quantity/i);

    const first = parsed.rows.find((row) => row.vendorCode === "11x14x62");
    assert.ok(first);
    assert.equal(first?.originalUnit, "/bndl");
    assert.equal(first?.gauge, 11);
    assert.equal(first?.lengthFt, 14);
    assert.equal(first?.piecesPerBundle, 62);
    assert.equal(first?.catalogSku, null);
    assert.equal(first?.catalogSkuSuggested, "BW-SL-11GV-14F-62");
    assert.equal(first?.weightLb, null);
    assert.equal(first?.normalizedPricePerLb, null);
    assert.ok(first?.warnings.some((warning) => warning.code === "missing_weight"));
    assert.ok(first?.warnings.some((warning) => warning.code === "wire_code_suggestion"));
    assert.equal(first?.finish, "unknown");
    assert.ok(Math.abs((first?.retailPreview.impliedRetail ?? 0) - first!.originalPrice / 0.75) < 1e-3);

    const box = parsed.rows.find((row) => /100# box wire/i.test(row.vendorCode || ""));
    assert.ok(box);
    assert.equal(box?.originalUnit, "/box");
    assert.equal(box?.weightLb, 100);
    assert.equal(box?.normalizedPricePerLb, 1.1564);

    const fifty = parsed.rows.find((row) => /50# box wire/i.test(row.vendorCode || ""));
    assert.equal(fifty?.weightLb, 50);
    assert.equal(fifty?.normalizedPricePerLb, 1.181);

    const xht = parsed.rows.find((row) => row.vendorCode === "XHT");
    assert.ok(xht);
    assert.equal(xht?.originalUnit, "/cwt");
    assert.equal(xht?.originalPrice, 136.84);
    assert.equal(xht?.normalizedPricePerLb, 1.3684);
  });

  it("keeps backwards compatibility with American Baling Products formula sheets", () => {
    const content = americanBalingSheet();
    const generic = parseGenericPriceSheet({ filename: "FV JASON 1.4.2027.xlsx", content });
    assert.equal(generic.layout, "abp");
    assert.equal(generic.rows.length, 118);
    assert.equal(generic.rows[0]?.catalogSku, WIRE_CATALOG[0].sku);
    assert.equal(generic.rows[0]?.weightLb, WIRE_CATALOG[0].weightLb);
    assert.equal(generic.rows[0]?.finish, "galvanized");
    assert.ok(generic.rows[0]?.normalizedPricePerLb != null);
    assert.ok(generic.sheets[0]?.summaryNotes.some((note) => /full pallet/i.test(note)));

    const legacy = parseVendorSubmission({
      attachments: [{ filename: "FV JASON 1.4.2027.xlsx", content }],
    });
    assert.equal(legacy.fullPalletPerLb, 1.32);
    assert.equal(legacy.underPalletPerLb, 1.42);
    assert.equal(Object.keys(legacy.skuOverrides).length, 118);
  });

  it("falls back to the generic parser for Accent sheets on the legacy submission path", () => {
    const parsed = parseVendorSubmission({
      attachments: [{ filename: "accent-wire-pricing-dec-2026.xlsx", content: readFileSync(ACCENT_FIXTURE) }],
    });
    assert.equal(parsed.layout, "generic");
    assert.equal(parsed.genericRows?.length, 13);
    assert.equal(Object.keys(parsed.skuOverrides).length, 0);
  });
});

describe("vendor cost import does not publish retail", () => {
  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    resetVendorSkuPricesStoreForTests();
    resetVendorPricingStoreForTests();
    invalidatePublishedRetailCache();
    setVendorPricingSendEmailForTests(async () => ({ ok: true, transport: "log" }));
  });

  it("saves Accent rows into vendor_sku_prices without writing published retail", async () => {
    const preview = await previewVendorPriceSheet({
      vendorId: "vendor-accent-wire",
      filename: "accent-wire-pricing-dec-2026.xlsx",
      content: readFileSync(ACCENT_FIXTURE),
    });
    assert.equal(preview.rows.length, 13);
    const saved = await commitVendorPriceSheet({
      vendorId: "vendor-accent-wire",
      filename: "accent-wire-pricing-dec-2026.xlsx",
      content: readFileSync(ACCENT_FIXTURE),
      mapping: preview.mapping,
      saveMapping: true,
    });
    assert.equal(saved.rowCount, 13);
    assert.equal(saved.publishedRetailUntouched, true);
    const prices = await listVendorSkuPrices({ vendorId: "vendor-accent-wire", status: "active" });
    assert.equal(prices.length, 13);
    assert.equal((await listPublishedRetail()).length, 0);
  });

  it("approves a generic inbound sheet as vendor costs without publishing retail", async () => {
    process.env.ALLOWED_VENDOR_EMAILS = "leigh@accentwire.example";
    const result = await ingestInboundEmail({
      senderEmail: "leigh@accentwire.example",
      subject: "December pricing",
      text: "Attached.",
      attachments: [{ filename: "accent-wire-pricing-dec-2026.xlsx", content: readFileSync(ACCENT_FIXTURE) }],
      skipVendorReply: true,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal((result.submission.parsed_line_items || []).length, 13);
    const approved = await decideSubmission({ submissionId: result.submission.id, decision: "approve" });
    assert.equal(approved.status, "approved");
    assert.equal((await listPublishedRetail()).length, 0);
  });
});

describe("public surfaces stay free of vendor cost tables", () => {
  it("does not mention private vendor price tables on public pages", () => {
    const publicFiles = ["app/page.tsx", "app/wire/page.tsx", "lib/pricing.ts", "components/Footer.tsx"];
    for (const file of publicFiles) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /vendor_sku_prices|Accent Wire|American Baling Products|Leigh Ann Moore|Amanda Darnold/i);
      assert.doesNotMatch(source, /Hattiesburg, MS|jason@oodaloli\.com/);
    }
  });
});
