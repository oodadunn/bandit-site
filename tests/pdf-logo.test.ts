import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, it } from "node:test";
import { PDFDocument } from "pdf-lib";
import { BANDIT_PDF_LOGO_PNG_BYTE_LENGTH } from "../lib/bandit-pdf-logo-png";
import { banditPdfLogoBytes, embedBanditPdfLogo } from "../lib/pdf-logo";
import { generatePurchaseOrderPdf } from "../lib/po-pdf";
import { createPurchaseOrder, resetPurchaseOrderStoreForTests } from "../lib/purchase-orders";
import {
  ensureSalesOrderIdentity,
  recordVendorQuote,
  resetOrderOpsStoreForTests,
  upsertOpsFromQuote,
} from "../lib/order-to-cash";
import { generateSalesOrderPdf } from "../lib/sales-order-pdf";

const PO_PDF = readFileSync(new URL("../lib/po-pdf.ts", import.meta.url), "utf8");
const SALES_ORDER_PDF = readFileSync(new URL("../lib/sales-order-pdf.ts", import.meta.url), "utf8");
const AGREEMENT_PDF = readFileSync(new URL("../app/api/partners/agreement-pdf/route.ts", import.meta.url), "utf8");
const PDF_LOGO = readFileSync(new URL("../lib/pdf-logo.ts", import.meta.url), "utf8");
const LOGO_FILE = fileURLToPath(new URL("../public/bandit-circle.png", import.meta.url));

const FORBIDDEN = /Hattiesburg|39401|jason@oodaloli\.com|601-447-7987/;

beforeEach(() => {
  resetPurchaseOrderStoreForTests();
  resetOrderOpsStoreForTests();
});

afterEach(() => {
  resetPurchaseOrderStoreForTests();
  resetOrderOpsStoreForTests();
});

describe("embedded Bandit PDF logo", () => {
  it("decodes the inlined raccoon PNG without reading public/", () => {
    const bytes = banditPdfLogoBytes();
    assert.equal(bytes.byteLength, BANDIT_PDF_LOGO_PNG_BYTE_LENGTH);
    assert.equal(bytes[0], 0x89);
    assert.equal(Buffer.from(bytes.subarray(1, 4)).toString("ascii"), "PNG");
    assert.match(PDF_LOGO, /console\.error\("Bandit PDF logo embed failed"/);
    assert.doesNotMatch(PDF_LOGO, /readFile|process\.cwd|fetch\(/);
  });

  it("is used by every PDF generator and does not leak personal contact copy", () => {
    for (const source of [PO_PDF, SALES_ORDER_PDF, AGREEMENT_PDF]) {
      assert.match(source, /embedBanditPdfLogo/);
      assert.doesNotMatch(source, /readFile|SALES_ORDER_LOGO_FILE/);
      assert.doesNotMatch(source, FORBIDDEN);
    }
  });

  it("still embeds the logo in PO and Sales Order PDFs when public/bandit-circle.png is absent", async () => {
    const hiddenDir = mkdtempSync(join(tmpdir(), "bandit-logo-"));
    const hiddenPath = join(hiddenDir, "bandit-circle.png");
    renameSync(LOGO_FILE, hiddenPath);
    try {
      const pdfDoc = await PDFDocument.create();
      const image = await embedBanditPdfLogo(pdfDoc);
      assert.equal(image.width, 716);
      assert.equal(image.height, 716);

      const created = await createPurchaseOrder({
        items: [{ sku: "BW-SL-14GV-14F-250", quantity: 10 }],
        ship_to: { city: "Tulsa", state: "OK", postal_code: "74103" },
      });
      const poPdf = Buffer.from(await generatePurchaseOrderPdf(created.order)).toString("latin1");
      assert.match(poPdf, /\/Image|\/XObject/);
      assert.doesNotMatch(poPdf, FORBIDDEN);

      const quoted = await upsertOpsFromQuote({
        orderId: "77777777-7777-7777-7777-777777777777",
        customer_name: "Alex Rivera",
        company: "Rivera Recycling",
        email: "alex@rivera.example",
        delivery_address: "100 Mill Rd",
        delivery_city: "Tulsa",
        delivery_state: "OK",
        delivery_zip: "74103",
        items: [{ product_id: "BW-SL-14GV-14F-250", product_name: "Single-loop bale ties", quantity: 10 }],
      });
      await recordVendorQuote(quoted.id, { vendor_delivered_cost_cents: 75000, target_margin_pct: 25 });
      const identified = await ensureSalesOrderIdentity(
        (await upsertOpsFromQuote({
          orderId: quoted.id,
          customer_name: quoted.customer_name!,
          company: quoted.company!,
          email: quoted.email!,
          delivery_address: quoted.delivery_address!,
          delivery_city: quoted.delivery_city!,
          delivery_state: quoted.delivery_state!,
          delivery_zip: quoted.delivery_zip!,
          items: quoted.items,
        }))
      );
      const soPdf = Buffer.from(await generateSalesOrderPdf(identified)).toString("latin1");
      assert.match(soPdf, /\/Image|\/XObject/);
      assert.doesNotMatch(soPdf, FORBIDDEN);
    } finally {
      renameSync(hiddenPath, LOGO_FILE);
      rmSync(hiddenDir, { recursive: true, force: true });
    }
  });
});
