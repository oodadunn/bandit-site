import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it, beforeEach } from "node:test";
import {
  buildLineItems,
  computeVendorUnitCostCents,
  createPurchaseOrder,
  dueDateForTerms,
  formatPoNumber,
  updatePurchaseOrder,
  nextPoSequence,
  parsePoNumber,
  resetPurchaseOrderStoreForTests,
  type VendorCostSnapshot,
} from "../lib/purchase-orders";
import { BANDIT_PO_ADDRESS, generatePurchaseOrderPdf } from "../lib/po-pdf";
import { getWireSku } from "../lib/wire-catalog";

const COSTS: VendorCostSnapshot = {
  fullPalletPerLb: 1.32,
  underPalletPerLb: 1.42,
  stumpPerSpool: 210,
  skuOverrides: {
    "BW-SL-14GV-14F-250": { fullPalletPriceUsd: 81.84, underPalletPriceUsd: 88.04, weightLb: 62 },
  },
};

describe("purchase order numbering", () => {
  it("formats sequential BW-PO-YYYY-NNNN values", () => {
    assert.equal(formatPoNumber(2026, 1), "BW-PO-2026-0001");
    assert.equal(formatPoNumber(2026, 42), "BW-PO-2026-0042");
    assert.deepEqual(parsePoNumber("BW-PO-2026-0001"), { year: 2026, sequence: 1 });
  });

  it("increments from the highest existing number in the same year", () => {
    assert.equal(nextPoSequence(["BW-PO-2026-0001", "BW-PO-2025-0099", "BW-PO-2026-0007"], 2026), 8);
    assert.equal(nextPoSequence([], 2026), 1);
  });

  it("computes Net 15, Net 30, and Due on Receipt due dates", () => {
    const issue = new Date("2026-12-20T12:00:00Z");
    assert.equal(dueDateForTerms(issue, "Net 15"), "2027-01-04");
    assert.equal(dueDateForTerms(issue, "Net 30"), "2027-01-19");
    assert.equal(dueDateForTerms(issue, "Due on Receipt"), "2026-12-20");
  });
});

describe("vendor cost calculation", () => {
  it("uses private SKU override bundle costs when present", () => {
    const cost = computeVendorUnitCostCents("BW-SL-14GV-14F-250", 5, COSTS);
    assert.equal(cost.costTbd, false);
    assert.equal(cost.unitCostCents, 8804);
  });

  it("falls back to per-pound vendor cost times catalog weight", () => {
    const product = getWireSku("BW-SL-11GV-12F-62");
    assert.ok(product);
    const cost = computeVendorUnitCostCents("BW-SL-11GV-12F-62", 5, COSTS);
    assert.equal(cost.unitCostCents, Math.round(product!.weightLb * 1.42 * 100));
  });

  it("returns $0.00 / TBD instead of throwing when cost fields are missing", () => {
    const cost = computeVendorUnitCostCents("BW-SL-14GV-14F-250", 5, {
      fullPalletPerLb: null,
      underPalletPerLb: null,
      stumpPerSpool: null,
      skuOverrides: {},
    });
    assert.equal(cost.unitCostCents, 0);
    assert.equal(cost.costTbd, true);
    const lines = buildLineItems([{ sku: "BW-SL-14GV-14F-250", quantity: 5 }], {
      fullPalletPerLb: null,
      underPalletPerLb: null,
      stumpPerSpool: null,
      skuOverrides: {},
    });
    assert.equal(lines[0]?.line_total_cents, 0);
    assert.equal(lines[0]?.cost_tbd, true);
  });
});

describe("idempotent purchase order creation", () => {
  beforeEach(() => {
    resetPurchaseOrderStoreForTests();
  });

  it("creates sequential draft POs and reuses the same Stripe session", async () => {
    const first = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
      stripe_session_id: "cs_test_123",
      ship_to: { name: "Pat Buyer", city: "Atlanta", state: "GA" },
    });
    const retry = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
      stripe_session_id: "cs_test_123",
    });
    const second = await createPurchaseOrder({
      items: [{ sku: "BW-SL-11GV-12F-62", quantity: 5 }],
      stripe_session_id: "cs_test_456",
    });

    const year = new Date().getUTCFullYear();
    assert.equal(first.created, true);
    assert.equal(first.order.po_number, formatPoNumber(year, 1));
    assert.equal(first.order.status, "draft");
    assert.equal(retry.created, false);
    assert.equal(retry.order.id, first.order.id);
    assert.equal(second.order.po_number, formatPoNumber(year, 2));
  });

  it("does not wipe vendor email or notes when patching AP status", async () => {
    const created = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
      vendor_email: "vendor@example.com",
      notes: "Keep this note",
      stripe_session_id: "cs_patch_keep",
    });
    const updated = await updatePurchaseOrder(created.order.id, {
      status: "scheduled_mercury",
      mercury_payment_ref: "MERC-9",
    });
    assert.equal(updated.vendor_email, "vendor@example.com");
    assert.equal(updated.notes, "Keep this note");
    assert.equal(updated.status, "scheduled_mercury");
    assert.equal(updated.mercury_payment_ref, "MERC-9");
  });
});

describe("purchase order PDF", () => {
  beforeEach(() => {
    resetPurchaseOrderStoreForTests();
  });

  it("renders a PDF with a %PDF- header", async () => {
    const created = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
      ship_to: {
        name: "Pat Buyer",
        company: "Pine Belt Recycling",
        line1: "100 Main St",
        city: "Atlanta",
        state: "GA",
        postal_code: "30303",
        phone: "601-555-0100",
      },
    });
    const pdf = await generatePurchaseOrderPdf(created.order);
    const header = Buffer.from(pdf.slice(0, 5)).toString("utf8");
    assert.equal(header, "%PDF-");
    assert.ok(pdf.byteLength > 500);
    assert.equal(BANDIT_PO_ADDRESS, "Ships Nationwide from Regional Warehouses");
    assert.doesNotMatch(BANDIT_PO_ADDRESS, /Hattiesburg|Woodland Hills|39402/i);
    const { inflateSync } = await import("node:zlib");
    const latin1 = Buffer.from(pdf).toString("latin1");
    const chunks = [latin1];
    const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
    let match: RegExpExecArray | null;
    while ((match = streamPattern.exec(latin1))) {
      try {
        chunks.push(inflateSync(Buffer.from(match[1], "latin1")).toString("latin1"));
      } catch {
        // Uncompressed streams stay in the raw PDF text.
      }
    }
    const text = chunks.join("\n").replace(/<([0-9A-Fa-f]+)>/g, (all, hex: string) => {
      if (hex.length % 2 !== 0) return all;
      return Buffer.from(hex, "hex").toString("latin1");
    });
    assert.match(text, /BANDIT WIRE LLC/);
    assert.match(text, /UNIT COST/);
    assert.match(text, /TOTAL/);
    assert.doesNotMatch(text, /Draft PO|review before emailing|Hattiesburg|jason@oodaloli\.com/i);
  });
});

describe("purchase order confidentiality", () => {
  it("keeps PO routes out of public nav, sitemap, and llms.txt", () => {
    const files = [
      "components/Nav.tsx",
      "components/Footer.tsx",
      "app/sitemap.ts",
      "app/llms.txt/route.ts",
      "app/llms-full.txt/route.ts",
    ];
    for (const file of files) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.doesNotMatch(source, /purchase-orders/);
      assert.doesNotMatch(source, /vendor_purchase_orders/);
    }
  });
});
