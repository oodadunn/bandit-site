import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { EmailPayload } from "../lib/email";
import { headerValue, parseInboundMime } from "../lib/inbound-mime";
import {
  decideSubmission,
  ingestInboundEmail,
  setVendorPricingSendEmailForTests,
  submissionApprovalBlockReason,
} from "../lib/vendor-pricing";
import { parseVendorEmailUnits, parseVendorSubmission, parseVendorText } from "../lib/vendor-pricing-parser";
import { resetVendorPricingStoreForTests, listSubmissions } from "../lib/vendor-pricing-store";
import { invalidatePublishedRetailCache } from "../lib/published-retail";
import { WIRE_CATALOG } from "../lib/wire-catalog";
import { getVendorSku } from "../lib/bandit-sku";
import { writeSimpleXlsx } from "../lib/xlsx-lite";
import { parseInboundMime as parseWorkerMime } from "../workers/pricing-email-router/src/index";

const VENDOR_EMAIL = "rates@acmesteel.example";

let emails: EmailPayload[] = [];

beforeEach(() => {
  emails = [];
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.RESEND_API_KEY;
  process.env.ALLOWED_VENDOR_EMAILS = VENDOR_EMAIL;
  process.env.ORDER_NOTIFY_EMAIL = "ops@banditwire.com";
  resetVendorPricingStoreForTests();
  invalidatePublishedRetailCache();
  setVendorPricingSendEmailForTests(async (payload) => {
    emails.push(payload);
    return { ok: true, transport: "log" };
  });
});

afterEach(() => {
  setVendorPricingSendEmailForTests(null);
  resetVendorPricingStoreForTests();
  invalidatePublishedRetailCache();
});

function americanBalingSheet(input: {
  full: string;
  under: string;
  box: string;
  sheetDate?: string;
}): Buffer {
  const underRate = Number(input.under);
  const rows: string[][] = [
    ["AMERICAN BALING PRODUCTS", "Price / LB", input.under, "", "", "", "", `Full pallet Quantity- $${input.full}/ LB PLUS FREIGHT`],
    ["", "", "", "", "", "", "", `Less than Pallet $${input.under}/ LB PLUS FREIGHT`],
    ["", "", "", "", "", "", "", `BOX WIRE (100 lb) $${input.box}/ BOX`],
    ["", "", "", "", "", "", "", "SPOOLS AVG WEIGHT #1800 EA quoted as needed"],
    ["PART NUMBER", "GENERIC", "TYPE", "DESCRIPTION", "WEIGHT", "PRICE PER BUNDLE", "BUNDLES PER GAYLORD"],
  ];
  WIRE_CATALOG.forEach((product, index) => {
    if (index === 40) {
      rows.push(["PART NUMBER", "GENERIC", "TYPE", "DESCRIPTION", "WEIGHT", "PRICE PER BUNDLE", "BUNDLES PER GAYLORD"]);
    }
    rows.push([
      getVendorSku(product.sku, "american-baling") ?? product.sku,
      `${product.gaugeLabel}ga`,
      "GV",
      product.lengthLabel,
      String(product.weightLb),
      (product.weightLb * underRate).toFixed(3),
      product.bundlesPerGaylord == null ? "Straight Bundle" : String(product.bundlesPerGaylord),
    ]);
  });
  return writeSimpleXlsx(rows, input.sheetDate || "Pricing");
}

function foldedOutlookMime(attachments: { filename: string; content: Buffer }[]): string {
  const boundary = "_008_BANDITTESTBOUNDARY_";
  const parts = [
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: quoted-printable",
    "",
    "Please see the attached price sheets.",
    `--${boundary}`,
    "Content-Type: image/jpeg; name=\"~WRD0001.jpg\"",
    "Content-Transfer-Encoding: base64",
    "Content-Disposition: inline; filename=\"~WRD0001.jpg\"",
    "Content-ID: <image001.jpg@01>",
    "",
    Buffer.from("fake-signature").toString("base64"),
    `--${boundary}`,
    "Content-Type: image/png; name=\"image001.png\"",
    "Content-Transfer-Encoding: base64",
    "Content-Disposition: inline; filename=\"image001.png\"",
    "",
    Buffer.from("fake-png").toString("base64"),
  ];
  for (const attachment of attachments) {
    parts.push(
      `--${boundary}`,
      `Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet; name="${attachment.filename}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${attachment.filename}"`,
      "",
      attachment.content.toString("base64")
    );
  }
  parts.push(`--${boundary}--`, "");
  return [
    `From: American Baling <${VENDOR_EMAIL}>`,
    "Subject: =?utf-8?B?RlYgSmFzb24gcHJpY2Ugc2hlZXRz?=",
    "MIME-Version: 1.0",
    "Content-Type: multipart/mixed;",
    `\tboundary="${boundary}"`,
    "",
    ...parts,
  ].join("\r\n");
}

describe("folded Outlook MIME extraction", () => {
  it("unfolds a wrapped Content-Type and captures both Excel attachments", () => {
    const dec = americanBalingSheet({ full: "1.32", under: "1.42", box: "102.50" });
    const jan = americanBalingSheet({ full: "1.34", under: "1.44", box: "104.50" });
    const raw = foldedOutlookMime([
      { filename: "FV JASON 12.7.26.xlsx", content: dec },
      { filename: "FV JASON 1.4.2027.xlsx", content: jan },
    ]);
    const headerBlock = raw.split(/\r?\n\r?\n/)[0];
    assert.match(headerValue(headerBlock, "Content-Type"), /boundary="_008_BANDITTESTBOUNDARY_"/);
    const parsed = parseInboundMime(raw);
    const workerParsed = parseWorkerMime(raw);
    assert.equal(parsed.subject, "FV Jason price sheets");
    assert.equal(parsed.attachments.length, 2);
    assert.deepEqual(
      parsed.attachments.map((file) => file.filename),
      ["FV JASON 12.7.26.xlsx", "FV JASON 1.4.2027.xlsx"]
    );
    assert.equal(workerParsed.attachments.length, 2);
    assert.equal(parsed.attachments.some((file) => /WRD|image001/i.test(file.filename)), false);
    assert.doesNotMatch(parsed.text, /Content-Transfer-Encoding:\s*base64/i);
  });
});

describe("American Baling workbook parsing", () => {
  it("parses the Dec 7 sheet at $1.32 / $1.42 / $102.50 with 118 of 118 SKUs", () => {
    const parsed = parseVendorSubmission({
      attachments: [{ filename: "FV JASON 12.7.26.xlsx", content: americanBalingSheet({ full: "1.32", under: "1.42", box: "102.50" }) }],
    });
    assert.equal(parsed.fullPalletPerLb, 1.32);
    assert.equal(parsed.underPalletPerLb, 1.42);
    assert.equal(parsed.boxPer100lb, 102.5);
    assert.equal(parsed.stumpPerSpool, null);
    assert.equal(parsed.effectiveDate, "2026-12-07");
    assert.equal(Object.keys(parsed.skuOverrides).length, 118);
    assert.equal(parsed.skuOverrides["BW-SL-14GV-14F-250"]?.underPalletPriceUsd, Number((62 * 1.42).toFixed(3)));
    assert.equal(parsed.skuOverrides["BW-SL-14GV-14F-250"]?.fullPalletPriceUsd, Number((62 * 1.32).toFixed(3)));
    assert.equal(parsed.skuOverrides["BW-SL-15GV-7F-500"]?.bundlesPerGaylord, null);
  });

  it("parses the Jan 4 sheet at $1.34 / $1.44 / $104.50 with 118 of 118 SKUs", () => {
    const parsed = parseVendorSubmission({
      attachments: [{ filename: "FV JASON 1.4.2027.xlsx", content: americanBalingSheet({ full: "1.34", under: "1.44", box: "104.50" }) }],
    });
    assert.equal(parsed.fullPalletPerLb, 1.34);
    assert.equal(parsed.underPalletPerLb, 1.44);
    assert.equal(parsed.boxPer100lb, 104.5);
    assert.equal(parsed.effectiveDate, "2027-01-04");
    assert.equal(Object.keys(parsed.skuOverrides).length, 118);
  });
});

describe("multi-attachment inbound splitting", () => {
  it("creates a separate submission per spreadsheet with filename effective dates", async () => {
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Two price sheets",
      text: "Please see attached.",
      attachments: [
        { filename: "FV JASON 12.7.26.xlsx", content: americanBalingSheet({ full: "1.32", under: "1.42", box: "102.50" }) },
        { filename: "FV JASON 1.4.2027.xlsx", content: americanBalingSheet({ full: "1.34", under: "1.44", box: "104.50" }) },
      ],
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.submissions.length, 2);
    const dates = result.submissions.map((row) => row.effective_date).sort();
    assert.deepEqual(dates, ["2026-12-07", "2027-01-04"]);
    assert.equal(result.submissions[0].parsed_full_pallet_per_lb === 1.32 || result.submissions[1].parsed_full_pallet_per_lb === 1.32, true);
    assert.equal(Object.keys(result.submissions[0].parsed_sku_overrides).length, 118);
    const stored = await listSubmissions(["pending_approval"]);
    assert.equal(stored.length, 2);
  });

  it("recovers spreadsheets from raw MIME text instead of parsing base64 as prices", async () => {
    const raw = foldedOutlookMime([
      { filename: "FV JASON 12.7.26.xlsx", content: americanBalingSheet({ full: "1.32", under: "1.42", box: "102.50" }) },
    ]);
    const poisoned = `${raw}\r\nboXWe57\r\n`;
    const units = parseVendorEmailUnits({ text: poisoned, attachments: [] });
    assert.equal(units.length, 1);
    assert.equal(units[0].parsed.boxPer100lb, 102.5);
    assert.notEqual(units[0].parsed.boxPer100lb, 57);
    const fromText = parseVendorText(poisoned);
    assert.equal(fromText.boxPer100lb, null);
    assert.equal(fromText.fullPalletPerLb, null);
  });
});

describe("validation gates and vendor reply safety", () => {
  it("does not confirm or allow approval when a spreadsheet parses zero SKUs", async () => {
    const emptySheet = writeSimpleXlsx([
      ["Price / LB", "1.42"],
      ["Full pallet Quantity- $1.32/ LB"],
    ]);
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Broken sheet",
      text: "Attached.",
      attachments: [{ filename: "broken.xlsx", content: emptySheet }],
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const flags = result.submission.validation_flags as Array<{ code: string; severity: string }>;
    assert.ok(flags.some((flag) => flag.code === "zero_skus" && flag.severity === "error"));
    assert.equal(
      emails.some((email) => email.tags?.includes("vendor-pricing-confirmation")),
      false
    );
    assert.ok(submissionApprovalBlockReason(result.submission));
    await assert.rejects(() => decideSubmission({ submissionId: result.submission.id, decision: "approve" }), /Cannot approve/);
  });

  it("skips vendor auto-reply when skipVendorReply is set", async () => {
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Replay",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027",
      skipVendorReply: true,
    });
    assert.equal(result.ok, true);
    assert.equal(
      emails.some((email) => email.tags?.includes("vendor-pricing-confirmation") || email.tags?.includes("vendor-pricing-clarifying")),
      false
    );
    const approval = emails.find((email) => email.tags?.includes("vendor-pricing"));
    assert.ok(approval);
    assert.match(approval.text, /Vendor email: not sent/);
    assert.doesNotMatch(approval.html + approval.text, /Hattiesburg, MS|jason@oodaloli\.com/);
    assert.match(approval.text, /catalog SKUs matched/);
  });

  it("does not treat random base64 fragments as box prices", () => {
    const parsed = parseVendorText("Thanks\nboXWe57\nMore notes");
    assert.equal(parsed.boxPer100lb, null);
  });

  it("refuses to approve a scheduled submission a second time", async () => {
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "January sheet",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027",
      skipVendorReply: true,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    const approved = await decideSubmission({ submissionId: result.submission.id, decision: "approve" });
    assert.equal(approved.status, "scheduled");
    await assert.rejects(
      () => decideSubmission({ submissionId: result.submission.id, decision: "approve" }),
      /no longer pending/
    );
  });
});
