/**
 * Customer Sales Order PDF. Delivered totals only — never vendor cost or margin.
 */
import { readFile } from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFImage, type PDFPage } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { SALES_ORDER_LOGO_FILE } from "@/lib/sales-order-brand";
import {
  SALES_ORDER_TERMS_INCORPORATION,
  SALES_ORDER_TERMS_SUMMARY,
} from "@/lib/commercial-terms";
import { formatUsdFromCents } from "@/lib/pricing";
import { formatSignedTimestamp } from "@/lib/order-to-cash-emails";
import { customerFacingTextLeaks, toCustomerSalesOrderView, type WireOpsOrder } from "@/lib/order-to-cash";

const GREEN_DARK = rgb(0.067, 0.369, 0.176);
const BLACK = rgb(0.08, 0.08, 0.08);
const GRAY = rgb(0.35, 0.38, 0.40);
const WHITE = rgb(1, 1, 1);
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 40;
const FOOTER_Y = 36;

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return [""];
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) <= maxWidth) current = next;
    else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

type PdfCursor = {
  pdfDoc: PDFDocument;
  page: PDFPage;
  y: number;
  font: PDFFont;
  fontBold: PDFFont;
};

function drawContinuationHeader(cursor: PdfCursor, salesOrderNumber: string | null) {
  cursor.page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 42, width: PAGE_WIDTH, height: 42, color: GREEN_DARK });
  cursor.page.drawText("BANDIT WIRE LLC", { x: MARGIN, y: PAGE_HEIGHT - 26, size: 11, font: cursor.fontBold, color: WHITE });
  cursor.page.drawText(salesOrderNumber || "Sales Order", {
    x: PAGE_WIDTH - MARGIN - 120,
    y: PAGE_HEIGHT - 26,
    size: 10,
    font: cursor.fontBold,
    color: WHITE,
  });
  cursor.y = PAGE_HEIGHT - 62;
}

function ensureSpace(cursor: PdfCursor, needed: number, salesOrderNumber: string | null) {
  if (cursor.y - needed >= FOOTER_Y + 16) return;
  cursor.page = cursor.pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  drawContinuationHeader(cursor, salesOrderNumber);
}

function draw(
  cursor: PdfCursor,
  text: string,
  salesOrderNumber: string | null,
  bold = false,
  size = 11,
  color = BLACK
) {
  const font = bold ? cursor.fontBold : cursor.font;
  const lines = wrapText(text, font, size, PAGE_WIDTH - MARGIN * 2);
  for (const line of lines) {
    ensureSpace(cursor, size + 4, salesOrderNumber);
    cursor.page.drawText(line, { x: MARGIN, y: cursor.y, size, font, color });
    cursor.y -= size + 4;
  }
}

export async function generateSalesOrderPdf(order: WireOpsOrder): Promise<Uint8Array> {
  const view = toCustomerSalesOrderView(order);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${view.sales_order_number || "Sales Order"} · Bandit Wire LLC`);
  pdfDoc.setAuthor(BRAND.legalName);
  pdfDoc.setSubject("Customer Sales Order");

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  let logo: PDFImage | null = null;
  try {
    const logoBytes = await readFile(path.join(process.cwd(), SALES_ORDER_LOGO_FILE));
    logo = await pdfDoc.embedPng(logoBytes);
  } catch (error) {
    console.error("Sales Order PDF logo embed failed", error);
  }
  const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 78, width: PAGE_WIDTH, height: 78, color: GREEN_DARK });
  const textX = logo ? MARGIN + 52 : MARGIN;
  if (logo) {
    page.drawImage(logo, { x: MARGIN, y: PAGE_HEIGHT - 66, width: 44, height: 44 });
  }
  page.drawText("BANDIT WIRE LLC", { x: textX, y: PAGE_HEIGHT - 36, size: 18, font: fontBold, color: WHITE });
  page.drawText("Nationwide delivery  ·  orders@banditwire.com  ·  banditwire.com", {
    x: textX,
    y: PAGE_HEIGHT - 54,
    size: 9,
    font,
    color: WHITE,
  });
  page.drawText(view.sales_order_number || "Sales Order", {
    x: PAGE_WIDTH - MARGIN - 140,
    y: PAGE_HEIGHT - 40,
    size: 12,
    font: fontBold,
    color: WHITE,
  });

  const cursor: PdfCursor = { pdfDoc, page, y: PAGE_HEIGHT - 110, font, fontBold };
  const soNumber = view.sales_order_number;

  draw(cursor, "Customer Sales Order", soNumber, true, 16);
  cursor.y -= 6;
  draw(cursor, `Bill / ship to: ${[view.company, view.customer_name].filter(Boolean).join(" · ")}`, soNumber);
  draw(
    cursor,
    [view.delivery_address, view.delivery_city, view.delivery_state, view.delivery_zip].filter(Boolean).join(", "),
    soNumber
  );
  draw(cursor, `Receiving: ${view.receiving_label}`, soNumber);
  if (view.phone) draw(cursor, `Phone: ${view.phone}`, soNumber);
  if (view.tax_exempt_note) draw(cursor, view.tax_exempt_note, soNumber, false, 10, GRAY);
  cursor.y -= 8;
  draw(cursor, "Wire", soNumber, true, 12);
  for (const item of view.items) {
    const spec = [item.gauge ? `${item.gauge} ga` : null, item.length_ft ? `${item.length_ft} ft` : null, item.package_label]
      .filter(Boolean)
      .join(" · ");
    draw(cursor, `${item.quantity} × ${item.product_name}${spec ? ` (${spec})` : ""}`, soNumber);
  }
  cursor.y -= 8;
  draw(
    cursor,
    `Delivered total: ${view.customer_delivered_total_cents != null ? formatUsdFromCents(view.customer_delivered_total_cents) : "Pending"}`,
    soNumber,
    true,
    13
  );
  draw(cursor, `Terms: ${view.payment_terms}`, soNumber);

  cursor.y -= 10;
  draw(cursor, "Commercial Terms & Conditions", soNumber, true, 12);
  cursor.y -= 2;
  for (const paragraph of SALES_ORDER_TERMS_SUMMARY) {
    draw(cursor, paragraph, soNumber, false, 8, GRAY);
    cursor.y -= 4;
  }
  draw(cursor, SALES_ORDER_TERMS_INCORPORATION, soNumber, false, 8, BLACK);

  if (view.signed) {
    cursor.y -= 10;
    draw(cursor, "Electronic signature audit record", soNumber, true, 12);
    draw(cursor, `Signer name: ${view.sales_order_signed_by_name || ""}`, soNumber, true, 10);
    draw(cursor, `Signer title: ${view.sales_order_signed_by_title || ""}`, soNumber, false, 10);
    if (view.sales_order_signed_at) {
      const signedAt = formatSignedTimestamp(view.sales_order_signed_at);
      draw(cursor, `Signed: ${signedAt.central}`, soNumber, false, 10, GRAY);
      draw(cursor, `Signed: ${signedAt.utc}`, soNumber, false, 10, GRAY);
    }
    draw(cursor, `Signer IP: ${view.sales_order_signature_ip || "not captured"}`, soNumber, false, 10, GRAY);
  }

  const bytes = await pdfDoc.save();
  const asText = Buffer.from(bytes).toString("latin1");
  if (customerFacingTextLeaks(asText)) {
    throw new Error("Sales Order PDF failed the privacy check.");
  }
  return bytes;
}
