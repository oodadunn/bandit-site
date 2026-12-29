import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import {
  getVendorSku,
  lookupSkuRecord,
  publicBanditSku,
  resolveBanditSku,
  vendorFacingSkuLabel,
} from "../lib/bandit-sku";
import { BOX_WIRE, STUMP_SPOOLS, WIRE_CATALOG, getBoxWire, getStumpSpool, getWireSku } from "../lib/wire-catalog";
import { getQuoteProduct } from "../lib/quote-products";
import { searchWireSkus } from "../lib/wire-selector";
import { buildLineItems } from "../lib/purchase-orders";
import { generatePurchaseOrderPdf } from "../lib/po-pdf";
import { generateSalesOrderPdf } from "../lib/sales-order-pdf";
import { toCustomerSalesOrderView, type WireOpsOrder } from "../lib/order-to-cash";

const ROOT = new URL("..", import.meta.url);
const MILL_SKU = /\b\d{3,5}(?:GV|BA|HT)\d{2,3}\b/;
const LEGACY_HORIZONTAL = /\b(?:BOX-1[0-2]-BA-(?:50|100)|(?:HT|BA)-1[0-2]-1800)\b/;

const PUBLIC_ROOTS = ["app", "components"];
const PUBLIC_SKIP = [
  "/admin/",
  "/components/admin/",
  "/vendor/",
  "/vendor-rfq/",
  "/vendor-tracking/",
  "/vendors/",
  "/api/admin/",
  "/api/vendor",
];

function walk(dir: string, files: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) walk(full, files);
    else if (/\.(ts|tsx|json|md)$/.test(entry)) files.push(full);
  }
  return files;
}

function isPublicFile(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  return !PUBLIC_SKIP.some((skip) => normalized.includes(skip));
}

describe("Bandit-native SKU system", () => {
  it("uses BW- SKUs as the canonical catalog identifiers", () => {
    assert.equal(WIRE_CATALOG.length, 118);
    for (const product of WIRE_CATALOG) {
      assert.match(product.sku, /^BW-SL-/);
      assert.doesNotMatch(product.sku, MILL_SKU);
    }
    assert.equal(getWireSku("BW-SL-14GV-14F-125")?.sku, "BW-SL-14GV-14F-125");
    assert.equal(getWireSku("BW-SL-13HGV-14F-125")?.gauge, 13.5);
    assert.equal(getWireSku("BW-SL-15GV-7F-500")?.tiesPerBundle, 500);
    for (const box of BOX_WIRE) assert.match(box.id, /^BW-BX-/);
    for (const spool of STUMP_SPOOLS) assert.match(spool.id, /^BW-ST-/);
  });

  it("silently resolves mill, Accent, and legacy horizontal codes", () => {
    assert.equal(resolveBanditSku("1414GV125"), "BW-SL-14GV-14F-125");
    assert.equal(resolveBanditSku("14135GV125"), "BW-SL-13HGV-14F-125");
    assert.equal(resolveBanditSku("715GV500"), "BW-SL-15GV-7F-500");
    assert.equal(resolveBanditSku("14x14x125"), "BW-SL-14GV-14F-125");
    assert.equal(resolveBanditSku("13.5x14x125"), "BW-SL-13HGV-14F-125");
    assert.equal(getWireSku("1414GV125")?.sku, "BW-SL-14GV-14F-125");
    assert.equal(getQuoteProduct("1414GV125")?.id, "BW-SL-14GV-14F-125");
    assert.equal(getBoxWire("BOX-11-BA-100")?.id, "BW-BX-11BA-100");
    assert.equal(getStumpSpool("HT-11-1800")?.id, "BW-ST-11HT-1800");
    assert.equal(searchWireSkus("1414GV125")[0]?.sku, "BW-SL-14GV-14F-125");
    assert.equal(publicBanditSku("1011GV125"), "BW-SL-11GV-10F-125");
  });

  it("keeps stored vendor price override keys backward compatible", () => {
    const stored = { "1414GV125": { weightLb: 31 } };
    assert.equal(lookupSkuRecord(stored, "BW-SL-14GV-14F-125")?.weightLb, 31);
    assert.equal(lookupSkuRecord(stored, "1414GV125")?.weightLb, 31);
  });

  it("translates Bandit SKUs to the active supplier SKU for vendor documents", () => {
    assert.equal(getVendorSku("BW-SL-14GV-14F-125", "American Baling Products"), "1414GV125");
    assert.equal(getVendorSku("BW-SL-14GV-14F-125", "Accent Wire"), "14x14x125");
    assert.equal(vendorFacingSkuLabel("BW-SL-14GV-14F-125", "American Baling Products"), "1414GV125 (BW-SL-14GV-14F-125)");
    const lines = buildLineItems([{ sku: "1414GV250", quantity: 5 }], {
      fullPalletPerLb: 1.32,
      underPalletPerLb: 1.42,
      stumpPerSpool: null,
      skuOverrides: { "1414GV250": { fullPalletPriceUsd: 81.84, underPalletPriceUsd: 88.04, weightLb: 62 } },
    });
    assert.equal(lines[0]?.sku, "BW-SL-14GV-14F-250");
  });

  it("keeps mill SKU codes off customer-facing source files", () => {
    const files = PUBLIC_ROOTS.flatMap((root) => walk(join(ROOT.pathname, root))).filter(isPublicFile);
    files.push(
      join(ROOT.pathname, "lib/sales-order-pdf.ts"),
      join(ROOT.pathname, "lib/order-to-cash-emails.ts"),
      join(ROOT.pathname, "lib/quote-products.ts"),
      join(ROOT.pathname, "lib/wire-catalog-data.json")
    );
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      assert.doesNotMatch(source, MILL_SKU, file);
      assert.doesNotMatch(source, LEGACY_HORIZONTAL, file);
      assert.doesNotMatch(source, /American Baling/i, file);
    }
  });

  it("prints Bandit SKUs on customer Sales Orders and supplier SKUs on vendor POs", async () => {
    const order = {
      sales_order_number: "SO-1001",
      customer_name: "Alex Rivera",
      company: "Rivera Recycling",
      email: "alex@rivera.example",
      phone: "918-555-0100",
      delivery_address: "100 Main",
      delivery_city: "Tulsa",
      delivery_state: "OK",
      delivery_zip: "74103",
      receiving_access: "commercial_dock",
      customer_notes: null,
      payment_terms: "Due Upon Acceptance (Card / ACH)",
      customer_delivered_total_cents: 25000,
      sales_order_signed_at: null,
      sales_order_signed_by_name: null,
      sales_order_signed_by_title: null,
      sales_order_signature_ip: null,
      stripe_invoice_url: null,
      stripe_payment_status: null,
      stripe_payment_method_type: null,
      paid_at: null,
      ops_status: "customer_quoted",
      carrier_name: null,
      pro_bol_number: null,
      estimated_delivery_date: null,
      items: [
        {
          id: "item-1",
          order_id: "ord-1",
          product_id: "1414GV125",
          product_name: "14 ga × 14 ft single-loop ties",
          gauge: "14",
          length_ft: 14,
          package_label: "125 ties / bundle",
          unit_price: 50,
          quantity: 5,
          line_total: 250,
        },
      ],
    } as unknown as WireOpsOrder;

    const view = toCustomerSalesOrderView(order);
    assert.equal(view.items[0]?.product_id, "BW-SL-14GV-14F-125");
    const salesPdf = await generateSalesOrderPdf(order);
    assert.ok(salesPdf.byteLength > 100);

    const poPdf = await generatePurchaseOrderPdf({
        id: "po-1",
        po_number: "PO-1001",
        order_id: "ord-1",
        stripe_session_id: null,
        stripe_invoice_id: null,
        stripe_subscription_id: null,
        vendor_id: "vendor-1",
        vendor_name: "American Baling Products",
        vendor_email: "vendor@example.com",
        status: "draft",
        payment_terms: "Net 15",
        due_date: null,
        ship_to: { city: "Tulsa", state: "OK", postal_code: "74103" },
        line_items: [
          {
            sku: "BW-SL-14GV-14F-125",
            description: "14 ga × 14 ft single-loop ties",
            gauge: "14",
            length: "14 ft",
            qty: 5,
            unit_type: "bundle",
            vendor_unit_cost_cents: 4402,
            line_total_cents: 22010,
            cost_tbd: false,
          },
        ],
        subtotal_cents: 22010,
        freight_cents: 0,
        total_cents: 22010,
        notes: null,
        mercury_payment_ref: null,
        drive_file_id: null,
        drive_web_view_link: null,
        resend_email_id: null,
        sent_at: null,
        paid_at: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
    assert.ok(poPdf.byteLength > 100);
    assert.equal(vendorFacingSkuLabel("BW-SL-14GV-14F-125", "American Baling Products"), "1414GV125 (BW-SL-14GV-14F-125)");
  });
});
