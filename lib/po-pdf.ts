/**
 * Bandit Wire LLC purchase-order PDF renderer.
 * Uses pdf-lib only — no headless Chrome — so it runs on Vercel serverless.
 * Vendor costs appear on this document because it is an internal/vendor artifact.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { drawBanditPdfLogo, embedBanditPdfLogo } from "@/lib/pdf-logo";
import { formatUsdFromCents } from "@/lib/pricing";
import type { PurchaseOrderRecord, PurchaseOrderLineItem, PurchaseOrderShipTo } from "@/lib/purchase-orders";
import { getVendorSku, publicBanditSku } from "@/lib/bandit-sku";

export const BANDIT_PO_ADDRESS = BRAND.fulfillment;

const CHARCOAL = rgb(0.039, 0.039, 0.039);
const SLATE = rgb(0.102, 0.102, 0.102);
const ACCENT = rgb(0.224, 1, 0.078);
const BLACK = rgb(0.08, 0.08, 0.08);
const GRAY = rgb(0.35, 0.38, 0.40);
const LINE = rgb(0.82, 0.84, 0.86);
const ROW_ALT = rgb(0.96, 0.97, 0.98);
const WHITE = rgb(1, 1, 1);
const DRAFT_BG = rgb(0.22, 0.22, 0.24);

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 40;
const TABLE_WIDTH = PAGE_WIDTH - MARGIN * 2;

const INTERNAL_NOTE_PATTERNS = [
  /draft po\b[^.]*\.?/gi,
  /review before emailing vendor[^.]*\.?/gi,
  /review vendor cost before sending\.?/gi,
  /manual\s*\/\s*phone\s*\/\s*quote order\.?/gi,
];

function money(cents: number, tbd = false): string {
  if (tbd || cents === 0) return tbd ? "$0.00 / TBD" : formatUsdFromCents(cents);
  return formatUsdFromCents(cents);
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });
}

export function vendorFacingPoNotes(notes: string | null | undefined): string | null {
  if (!notes?.trim()) return null;
  let cleaned = notes;
  for (const pattern of INTERNAL_NOTE_PATTERNS) {
    cleaned = cleaned.replace(pattern, " ");
  }
  cleaned = cleaned.replace(/\s+/g, " ").trim();
  return cleaned || null;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawWrapped(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: PDFFont,
  size: number,
  color = BLACK,
  lineHeight = size + 3
): number {
  const lines = wrapText(text, font, size, maxWidth);
  for (const line of lines) {
    page.drawText(line, { x, y, size, font, color });
    y -= lineHeight;
  }
  return y;
}

function shipToLines(shipTo: PurchaseOrderShipTo): string[] {
  return [
    shipTo.company || null,
    shipTo.name || null,
    shipTo.line1 || null,
    shipTo.line2 || null,
    [shipTo.city, shipTo.state, shipTo.postal_code].filter(Boolean).join(", ") || null,
    shipTo.country || null,
    shipTo.phone ? `Phone: ${shipTo.phone}` : null,
    shipTo.delivery_notes ? `Notes: ${shipTo.delivery_notes}` : null,
  ].filter((line): line is string => Boolean(line && line.trim()));
}

function wireSpec(item: PurchaseOrderLineItem): string {
  if (item.description?.trim()) return item.description.trim();
  const parts = [item.gauge ? `${item.gauge} ga` : null, item.length ? `${item.length}` : null].filter(Boolean);
  return parts.join(" · ") || item.sku;
}

function drawRightText(
  page: PDFPage,
  text: string,
  right: number,
  y: number,
  font: PDFFont,
  size: number,
  color = BLACK
) {
  page.drawText(text, { x: right - font.widthOfTextAtSize(text, size), y, size, font, color });
}

export async function generatePurchaseOrderPdf(po: PurchaseOrderRecord): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${po.po_number} · Bandit Wire LLC Purchase Order`);
  pdfDoc.setAuthor(BRAND.legalName);
  pdfDoc.setSubject("Vendor purchase order");
  pdfDoc.setCreator("Bandit Wire LLC");

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const logo: PDFImage = await embedBanditPdfLogo(pdfDoc);

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - 36;

  const drawHeader = (target: PDFPage, continued = false) => {
    target.drawRectangle({ x: 0, y: PAGE_HEIGHT - 82, width: PAGE_WIDTH, height: 82, color: CHARCOAL });
    target.drawRectangle({ x: 0, y: PAGE_HEIGHT - 86, width: PAGE_WIDTH, height: 4, color: ACCENT });
    const textX = MARGIN + 54;
    drawBanditPdfLogo(target, logo, { x: MARGIN, y: PAGE_HEIGHT - 68, size: 46 });
    target.drawText("BANDIT WIRE LLC", {
      x: textX,
      y: PAGE_HEIGHT - 36,
      size: 18,
      font: fontBold,
      color: WHITE,
    });
    target.drawText(BANDIT_PO_ADDRESS, {
      x: textX,
      y: PAGE_HEIGHT - 52,
      size: 8,
      font,
      color: WHITE,
    });
    target.drawText(`${BRAND.email}  ·  ${BRAND.phoneDisplay}  ·  ${BRAND.siteUrl.replace("https://", "")}`, {
      x: textX,
      y: PAGE_HEIGHT - 64,
      size: 8,
      font,
      color: WHITE,
    });
    const poLabel = continued ? `${po.po_number}  (continued)` : po.po_number;
    const poWidth = fontBold.widthOfTextAtSize(poLabel, 12);
    target.drawText("PURCHASE ORDER", {
      x: PAGE_WIDTH - MARGIN - fontBold.widthOfTextAtSize("PURCHASE ORDER", 9),
      y: PAGE_HEIGHT - 30,
      size: 9,
      font: fontBold,
      color: ACCENT,
    });
    target.drawText(poLabel, {
      x: PAGE_WIDTH - MARGIN - poWidth,
      y: PAGE_HEIGHT - 48,
      size: 12,
      font: fontBold,
      color: WHITE,
    });
    if (po.status === "draft") {
      const pill = "DRAFT";
      const pillWidth = fontBold.widthOfTextAtSize(pill, 8) + 12;
      target.drawRectangle({
        x: PAGE_WIDTH - MARGIN - pillWidth,
        y: PAGE_HEIGHT - 70,
        width: pillWidth,
        height: 14,
        color: DRAFT_BG,
      });
      target.drawText(pill, {
        x: PAGE_WIDTH - MARGIN - pillWidth + 6,
        y: PAGE_HEIGHT - 66,
        size: 8,
        font: fontBold,
        color: WHITE,
      });
    }
  };

  drawHeader(page);
  y = PAGE_HEIGHT - 108;

  const meta = [
    ["Issue date", formatDate(po.created_at)],
    ["Payment terms", po.payment_terms || "Net 15"],
    ["Due date", formatDate(po.due_date)],
    ["Status", po.status === "draft" ? "Draft" : po.status.replace("_", " ")],
  ];
  meta.forEach((row, index) => {
    const x = MARGIN + index * 133;
    page.drawText(row[0].toUpperCase(), { x, y, size: 7, font: fontBold, color: GRAY });
    page.drawText(row[1], { x, y: y - 14, size: 10, font: fontBold, color: BLACK });
  });
  y -= 40;

  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 1, color: LINE });
  y -= 22;

  const colWidth = (PAGE_WIDTH - MARGIN * 2 - 16) / 2;
  page.drawText("VENDOR", { x: MARGIN, y, size: 8, font: fontBold, color: SLATE });
  page.drawText("SHIP TO  ·  DROP-SHIP CUSTOMER", { x: MARGIN + colWidth + 16, y, size: 8, font: fontBold, color: SLATE });
  y -= 16;
  let vendorY = y;
  vendorY = drawWrapped(page, po.vendor_name, MARGIN, vendorY, colWidth, fontBold, 11);
  if (po.vendor_email) vendorY = drawWrapped(page, po.vendor_email, MARGIN, vendorY, colWidth, font, 9, GRAY);
  vendorY = drawWrapped(page, "Please confirm receipt of this PO and ship to the customer address at right.", MARGIN, vendorY - 4, colWidth, font, 8, GRAY);

  let shipY = y;
  const shipLines = shipToLines(po.ship_to);
  if (!shipLines.length) {
    shipY = drawWrapped(page, "Ship-to details were not collected.", MARGIN + colWidth + 16, shipY, colWidth, font, 9, GRAY);
  } else {
    for (const line of shipLines) {
      shipY = drawWrapped(page, line, MARGIN + colWidth + 16, shipY, colWidth, font, 9);
    }
  }
  y = Math.min(vendorY, shipY) - 18;
  page.drawText("LINE ITEMS", { x: MARGIN, y, size: 8, font: fontBold, color: SLATE });
  y -= 16;

  const columns = [
    { key: "sku", label: "SKU", x: MARGIN, width: 118, align: "left" as const },
    { key: "spec", label: "WIRE SPEC", x: MARGIN + 118, width: 136, align: "left" as const },
    { key: "qty", label: "QTY", x: MARGIN + 254, width: 40, align: "right" as const },
    { key: "unit", label: "UNIT", x: MARGIN + 294, width: 54, align: "left" as const },
    { key: "cost", label: "UNIT COST", x: MARGIN + 348, width: 92, align: "right" as const },
    { key: "total", label: "TOTAL", x: MARGIN + 440, width: 92, align: "right" as const },
  ];

  const drawTableHeader = (target: PDFPage, top: number) => {
    target.drawRectangle({ x: MARGIN, y: top - 18, width: TABLE_WIDTH, height: 22, color: CHARCOAL });
    for (const col of columns) {
      if (col.align === "right") {
        drawRightText(target, col.label, col.x + col.width - 6, top - 11, fontBold, 7, WHITE);
      } else {
        target.drawText(col.label, { x: col.x + 4, y: top - 11, size: 7, font: fontBold, color: WHITE });
      }
    }
    return top - 24;
  };

  y = drawTableHeader(page, y);

  const ensureSpace = (needed: number) => {
    if (y - needed > 70) return;
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawHeader(page, true);
    y = PAGE_HEIGHT - 108;
    y = drawTableHeader(page, y);
  };

  po.line_items.forEach((item, index) => {
    const spec = wireSpec(item);
    const specLines = wrapText(spec, font, 8, columns[1].width - 8);
    const banditSku = publicBanditSku(item.sku) || item.sku;
    const vendorSku = getVendorSku(banditSku, po.vendor_name) || banditSku;
    const skuLines = vendorSku !== banditSku ? [vendorSku, banditSku] : [banditSku || "—"];
    const rowHeight = Math.max(18, Math.max(specLines.length, skuLines.length) * 11 + 8);
    ensureSpace(rowHeight + 4);
    if (index % 2 === 0) {
      page.drawRectangle({
        x: MARGIN,
        y: y - rowHeight + 12,
        width: TABLE_WIDTH,
        height: rowHeight,
        color: ROW_ALT,
      });
    }
    const textY = y;
    skuLines.forEach((line, lineIndex) => {
      page.drawText(line, {
        x: columns[0].x + 4,
        y: textY - lineIndex * 11,
        size: lineIndex === 0 ? 8 : 7,
        font: lineIndex === 0 ? fontBold : font,
        color: lineIndex === 0 ? BLACK : GRAY,
      });
    });
    specLines.forEach((line, lineIndex) => {
      page.drawText(line, { x: columns[1].x + 4, y: textY - lineIndex * 11, size: 8, font, color: BLACK });
    });
    drawRightText(page, String(item.qty ?? 0), columns[2].x + columns[2].width - 6, textY, font, 8);
    page.drawText(item.unit_type || "bundle", { x: columns[3].x + 4, y: textY, size: 8, font, color: BLACK });
    drawRightText(page, money(item.vendor_unit_cost_cents, item.cost_tbd), columns[4].x + columns[4].width - 6, textY, font, 8);
    drawRightText(
      page,
      money(item.line_total_cents, item.cost_tbd),
      columns[5].x + columns[5].width - 6,
      textY,
      fontBold,
      8
    );
    y -= rowHeight;
  });

  ensureSpace(120);
  y -= 8;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 1, color: LINE });
  y -= 20;

  const totalsX = PAGE_WIDTH - MARGIN - 180;
  const drawTotal = (label: string, value: string, bold = false) => {
    page.drawText(label, { x: totalsX, y, size: 9, font: bold ? fontBold : font, color: GRAY });
    const used = bold ? fontBold : font;
    page.drawText(value, {
      x: PAGE_WIDTH - MARGIN - used.widthOfTextAtSize(value, 9),
      y,
      size: 9,
      font: used,
      color: BLACK,
    });
    y -= 14;
  };
  drawTotal("Subtotal", formatUsdFromCents(po.subtotal_cents));
  drawTotal("Freight", po.freight_cents ? formatUsdFromCents(po.freight_cents) : "$0.00 / TBD");
  drawTotal("Total", formatUsdFromCents(po.total_cents), true);

  const notes = vendorFacingPoNotes(po.notes);
  y -= 10;
  if (notes) {
    page.drawText("NOTES", { x: MARGIN, y, size: 8, font: fontBold, color: SLATE });
    y -= 14;
    y = drawWrapped(page, notes, MARGIN, y, PAGE_WIDTH - MARGIN * 2, font, 9, BLACK);
    y -= 8;
  }

  ensureSpace(70);
  page.drawRectangle({
    x: MARGIN,
    y: 36,
    width: PAGE_WIDTH - MARGIN * 2,
    height: 52,
    color: rgb(0.96, 0.97, 0.98),
  });
  page.drawText("REMITTANCE", { x: MARGIN + 10, y: 72, size: 8, font: fontBold, color: CHARCOAL });
  page.drawText("Pay via Mercury ACH. Include this PO number on the remittance.", {
    x: MARGIN + 10,
    y: 58,
    size: 8,
    font,
    color: BLACK,
  });
  page.drawText(`${BRAND.legalName}  ·  ${BANDIT_PO_ADDRESS}  ·  ${BRAND.email}  ·  ${BRAND.phoneDisplay}`, {
    x: MARGIN + 10,
    y: 46,
    size: 8,
    font,
    color: GRAY,
  });

  return pdfDoc.save();
}
