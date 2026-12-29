import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { inflateSync } from "node:zlib";
import {
  COMMERCIAL_TERMS_URL,
  SALES_ORDER_ACCEPTANCE_LABEL,
  SALES_ORDER_TERMS_INCORPORATION,
  SALES_ORDER_TERMS_SUMMARY,
} from "../lib/commercial-terms";
import {
  customerFacingTextLeaks,
  ensureSalesOrderIdentity,
  getOpsOrder,
  recordVendorQuote,
  resetOrderOpsStoreForTests,
  signSalesOrder,
  toCustomerSalesOrderView,
  upsertOpsFromQuote,
} from "../lib/order-to-cash";
import { generateSalesOrderPdf } from "../lib/sales-order-pdf";

const TERMS_PAGE = readFileSync(new URL("../app/terms/page.tsx", import.meta.url), "utf8");
const SALES_ORDER_CLIENT = readFileSync(new URL("../app/orders/so/[token]/SalesOrderClient.tsx", import.meta.url), "utf8");
const SALES_ORDER_PDF = readFileSync(new URL("../lib/sales-order-pdf.ts", import.meta.url), "utf8");

function decodePdfHexStrings(content: string): string {
  return content.replace(/<([0-9A-Fa-f]+)>/g, (all, hex: string) => {
    if (hex.length % 2 !== 0) return all;
    return Buffer.from(hex, "hex").toString("latin1");
  });
}

function inflatePdfText(bytes: Uint8Array): string {
  const latin1 = Buffer.from(bytes).toString("latin1");
  const chunks = [latin1];
  const streamPattern = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamPattern.exec(latin1))) {
    try {
      chunks.push(decodePdfHexStrings(inflateSync(Buffer.from(match[1], "latin1")).toString("latin1")));
    } catch {
      // Uncompressed or non-Flate streams stay in the raw PDF text.
    }
  }
  return chunks.join("\n");
}

const FORBIDDEN = [
  /Hattiesburg/i,
  /Woodland Hills/i,
  /jason@oodaloli\.com/i,
  /601-447-7987/,
  /American Baling Products/i,
  /Amanda/,
  /\$\/lb/i,
  /25%\s*margin/i,
  /Georgia/i,
  /baler repair/i,
  /equipment sales and leasing/i,
];

describe("Bandit Wire commercial terms", () => {
  it("rewrites /terms as Bandit Wire LLC Commercial Terms & Conditions of Sale", () => {
    assert.match(TERMS_PAGE, /Commercial Terms &amp; Conditions of Sale/);
    assert.match(TERMS_PAGE, /Bandit Wire LLC/);
    assert.match(TERMS_PAGE, /Scope & Acceptance/);
    assert.match(TERMS_PAGE, /Quotes & Pricing/);
    assert.match(TERMS_PAGE, /valid for 7 calendar days/);
    assert.match(TERMS_PAGE, /Payment Terms & Authorization/);
    assert.match(TERMS_PAGE, /ACH Direct Debit/);
    assert.match(TERMS_PAGE, /7 days/);
    assert.match(TERMS_PAGE, /Title, Risk of Loss & Freight Accessorials/);
    assert.match(TERMS_PAGE, /48 hours/);
    assert.match(TERMS_PAGE, /orders@banditwire\.com/);
    assert.match(TERMS_PAGE, /Product Specifications & Baler Compatibility/);
    assert.match(TERMS_PAGE, /20% restocking fee/);
    assert.match(TERMS_PAGE, /tax-exemption certificate/);
    assert.match(TERMS_PAGE, /LIMITED TO THE PURCHASE PRICE PAID FOR THE AFFECTED ORDER/);
    assert.match(TERMS_PAGE, /Force Majeure/);
    assert.match(TERMS_PAGE, /ESIGN Act/);
    assert.match(TERMS_PAGE, /UETA/);
    assert.match(TERMS_PAGE, /State of Mississippi/);
    assert.match(TERMS_PAGE, /BRAND\.phoneDisplay|857-422-6348/);
    assert.doesNotMatch(TERMS_PAGE, /Georgia/);
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(TERMS_PAGE, pattern, `terms page matched ${pattern}`);
    }
    assert.equal(customerFacingTextLeaks(TERMS_PAGE), false);
  });

  it("puts the commercial terms summary and ESIGN acceptance language on the Sales Order page", () => {
    assert.match(SALES_ORDER_CLIENT, /Commercial Terms &amp; Conditions/);
    assert.match(SALES_ORDER_CLIENT, /SALES_ORDER_TERMS_SUMMARY/);
    assert.match(SALES_ORDER_CLIENT, /banditwire\.com\/terms/);
    assert.match(SALES_ORDER_CLIENT, /target="_blank"/);
    assert.match(SALES_ORDER_CLIENT, /authorized to bind the Buyer named above/);
    assert.match(SALES_ORDER_CLIENT, /ESIGN Act and UETA/);
    assert.match(SALES_ORDER_CLIENT, /sales_order_signature_ip/);
    assert.doesNotMatch(SALES_ORDER_CLIENT, /I agree & authorize this Sales Order/);
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(SALES_ORDER_CLIENT, pattern, `Sales Order page matched ${pattern}`);
    }
    assert.match(SALES_ORDER_ACCEPTANCE_LABEL, /authorized to bind the Buyer named above/);
    assert.match(SALES_ORDER_TERMS_INCORPORATION, /https:\/\/www\.banditwire\.com\/terms/);
    assert.equal(COMMERCIAL_TERMS_URL, "https://www.banditwire.com/terms");
    assert.ok(SALES_ORDER_TERMS_SUMMARY.length >= 8);
  });

  it("bakes commercial terms and the signature audit block into the Sales Order PDF", async () => {
    resetOrderOpsStoreForTests();
    const seeded = await upsertOpsFromQuote({
      orderId: "22222222-2222-2222-2222-222222222222",
      customer_name: "Alex Rivera",
      company: "Rivera Recycling",
      email: "alex@rivera.example",
      delivery_address: "100 Mill Rd",
      delivery_city: "Tulsa",
      delivery_state: "OK",
      delivery_zip: "74103",
      receiving_access: "liftgate",
      items: [
        {
          product_id: "BW-SL-14GV-14F-250",
          product_name: "Single-loop bale ties",
          gauge: "14",
          length_ft: 14,
          package_label: "250 ties / bundle",
          quantity: 10,
        },
      ],
    });
    await recordVendorQuote(seeded.id, { vendor_delivered_cost_cents: 75000, target_margin_pct: 25 });
    const quoted = await getOpsOrder(seeded.id);
    assert.ok(quoted);
    const order = await ensureSalesOrderIdentity(quoted);
    const signed = await signSalesOrder(order.sales_order_token!, {
      name: "Alex Rivera",
      title: "Plant Manager",
      agreed: true,
      ip: "203.0.113.10",
    });
    const view = toCustomerSalesOrderView(signed);
    assert.equal(view.sales_order_signature_ip, "203.0.113.10");

    const pdf = inflatePdfText(await generateSalesOrderPdf(signed));
    assert.match(pdf, /Commercial Terms/);
    assert.match(pdf, /within 48/);
    assert.match(pdf, /hours of delivery/);
    assert.match(pdf, /Mississippi/);
    assert.match(pdf, /www\.banditwire\.com\/terms/);
    assert.match(pdf, /Alex Rivera/);
    assert.match(pdf, /Plant Manager/);
    assert.match(pdf, /203\.0\.113\.10/);
    assert.match(pdf, /America\/Chicago|CST|CDT|CT/);
    assert.match(pdf, /UTC/);
    assert.equal(customerFacingTextLeaks(pdf), false);
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(pdf, pattern, `Sales Order PDF matched ${pattern}`);
    }
    assert.match(SALES_ORDER_PDF, /sales_order_signature_ip/);
    assert.match(SALES_ORDER_PDF, /SALES_ORDER_TERMS_SUMMARY/);
  });
});
