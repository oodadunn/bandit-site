/**
 * Bandit Wire LLC purchase-order PDF renderer.
 * Uses pdf-lib only — no headless Chrome — so it runs on Vercel serverless.
 * Vendor costs appear on this document because it is an internal/vendor artifact.
 */
import { readFile } from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { SALES_ORDER_LOGO_FILE } from "@/lib/sales-order-brand";
import { formatUsdFromCents } from "@/lib/pricing";
import type { PurchaseOrderRecord, PurchaseOrderLineItem, PurchaseOrderShipTo } from "@/lib/purchase-orders";

export const BANDIT_PO_ADDRESS = BRAND.fulfillment;

const GREEN = rgb(0.086, 0.639, 0.290);
const GREEN_DARK = rgb(0.067, 0.369, 0.176);
const BLACK = rgb(0.08, 0.08, 0.08);
const GRAY = rgb(0.35, 0.38, 0.40);
const LINE = rgb(0.82, 0.86, 0.84);
const ROW_ALT = rgb(0.96, 0.98, 0.96);
const WHITE = rgb(1, 1, 1);

const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 40;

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

export async function generatePurchaseOrderPdf(po: PurchaseOrderRecord): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${po.po_number} · Bandit Wire LLC Purchase Order`);
  pdfDoc.setAuthor(BRAND.legalName);
  pdfDoc.setSubject("Vendor purchase order");
  pdfDoc.setCreator("Bandit Wire LLC");

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  try {
    logo = await pdfDoc.embedPng(await readFile(path.join(process.cwd(), SALES_ORDER_LOGO_FILE)));
  } catch (error) {
    console.error("Purchase order PDF logo embed failed", error);
  }

  let page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  let y = PAGE_HEIGHT - 36;

  const drawHeader = (target: PDFPage, continued = false) => {
    target.drawRectangle({ x: 0, y: PAGE_HEIGHT - 78, width: PAGE_WIDTH, height: 78, color: GREEN_DARK });
    const textX = logo ? MARGIN + 52 : MARGIN;
    if (logo) {
      target.drawImage(logo, { x: MARGIN, y: PAGE_HEIGHT - 66, width: 44, height: 44 });
    }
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
    target.drawText(`${BRAND.email}  ·  ${BRAND.phoneDisplay}  ·  ${BRAND.domain}`, {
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
      y: PAGE_HEIGHT - 32,
      size: 9,
      font: fontBold,
      color: WHITE,
    });
    target.drawText(poLabel, {
      x: PAGE_WIDTH - MARGIN - poWidth,
      y: PAGE_HEIGHT - 50,
      size: 12,
      font: fontBold,
      color: WHITE,
    });
  };

  drawHeader(page);
  y = PAGE_HEIGHT - 100;

  const meta = [
    ["Issue date", formatDate(po.created_at)],
    ["Payment terms", po.payment_terms || "Net 15"],
    ["Due date", formatDate(po.due_date)],
    ["Status", po.status.replace("_", " ")],
  ];
  meta.forEach((row, index) => {
    const x = MARGIN + index * 133;
    page.drawText(row[0].toUpperCase(), { x, y, size: 7, font: fontBold, color: GREEN });
    page.drawText(row[1], { x, y: y - 14, size: 10, font: fontBold, color: BLACK });
  });
  y -= 40;

  page.drawLine({ start: { x: MARGIN, y }, end: { x: PAGE_WIDTH - MARGIN, y }, thickness: 1, color: LINE });
  y -= 22;

  const colWidth = (PAGE_WIDTH - MARGIN * 2 - 16) / 2;
  page.drawText("VENDOR", { x: MARGIN, y, size: 8, font: fontBold, color: GREEN });
  page.drawText("SHIP TO  ·  DROP-SHIP CUSTOMER", { x: MARGIN + colWidth + 16, y, size: 8, font: fontBold, color: GREEN });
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

  const columns = [
    { key: "sku", label: "SKU", x: MARGIN, width: 78 },
    { key: "spec", label: "WIRE SPEC", x: MARGIN + 78, width: 168 },
    { key: "qty", label: "QTY", x: MARGIN + 246, width: 36 },
    { key: "unit", label: "UNIT", x: MARGIN + 282, width: 52 },
    { key: "cost", label: "UNIT COST", x: MARGIN + 334, width: 78 },
    { key: "total", label: "EXTENDED", x: MARGIN + 412, width: 80 },
  ];

  const drawTableHeader = (target: PDFPage, top: number) => {
    target.drawRectangle({ x: MARGIN, y: top - 16, width: PAGE_WIDTH - MARGIN * 2, height: 20, color: GREEN });
    for (const col of columns) {
      target.drawText(col.label, { x: col.x + 4, y: top - 10, size: 7, font: fontBold, color: WHITE });
    }
    return top - 22;
  };

  y = drawTableHeader(page, y);

  const ensureSpace = (needed: number) => {
    if (y - needed > 70) return;
    page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    drawHeader(page, true);
    y = PAGE_HEIGHT - 100;
    y = drawTableHeader(page, y);
  };

  po.line_items.forEach((item, index) => {
    const spec = wireSpec(item);
    const specLines = wrapText(spec, font, 8, columns[1].width - 8);
    const rowHeight = Math.max(18, specLines.length * 11 + 8);
    ensureSpace(rowHeight + 4);
    if (index % 2 === 0) {
      page.drawRectangle({
        x: MARGIN,
        y: y - rowHeight + 12,
        width: PAGE_WIDTH - MARGIN * 2,
        height: rowHeight,
        color: ROW_ALT,
      });
    }
    const textY = y;
    page.drawText(item.sku || "—", { x: columns[0].x + 4, y: textY, size: 8, font: fontBold, color: BLACK });
    specLines.forEach((line, lineIndex) => {
      page.drawText(line, { x: columns[1].x + 4, y: textY - lineIndex * 11, size: 8, font, color: BLACK });
    });
    page.drawText(String(item.qty ?? 0), { x: columns[2].x + 4, y: textY, size: 8, font, color: BLACK });
    page.drawText(item.unit_type || "bundle", { x: columns[3].x + 4, y: textY, size: 8, font, color: BLACK });
    page.drawText(money(item.vendor_unit_cost_cents, item.cost_tbd), {
      x: columns[4].x + 4,
      y: textY,
      size: 8,
      font,
      color: BLACK,
    });
    page.drawText(money(item.line_total_cents, item.cost_tbd), {
      x: columns[5].x + 4,
      y: textY,
      size: 8,
      font: fontBold,
      color: BLACK,
    });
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

  y -= 10;
  if (po.notes) {
    page.drawText("NOTES", { x: MARGIN, y, size: 8, font: fontBold, color: GREEN });
    y -= 14;
    y = drawWrapped(page, po.notes, MARGIN, y, PAGE_WIDTH - MARGIN * 2, font, 9, BLACK);
    y -= 8;
  }

  ensureSpace(70);
  page.drawRectangle({
    x: MARGIN,
    y: 36,
    width: PAGE_WIDTH - MARGIN * 2,
    height: 52,
    color: rgb(0.94, 0.98, 0.95),
  });
  page.drawText("REMITTANCE", { x: MARGIN + 10, y: 72, size: 8, font: fontBold, color: GREEN_DARK });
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
