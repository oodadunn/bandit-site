/**
 * Customer Sales Order PDF. Delivered totals only — never vendor cost or margin.
 */
import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { BRAND } from "@/lib/brand";
import { formatUsdFromCents } from "@/lib/pricing";
import { customerFacingTextLeaks, toCustomerSalesOrderView, type WireOpsOrder } from "@/lib/order-to-cash";

const GREEN_DARK = rgb(0.067, 0.369, 0.176);
const BLACK = rgb(0.08, 0.08, 0.08);
const GRAY = rgb(0.35, 0.38, 0.40);
const WHITE = rgb(1, 1, 1);
const PAGE_WIDTH = 612;
const PAGE_HEIGHT = 792;
const MARGIN = 40;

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

export async function generateSalesOrderPdf(order: WireOpsOrder): Promise<Uint8Array> {
  const view = toCustomerSalesOrderView(order);
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(`${view.sales_order_number || "Sales Order"} · Bandit Wire LLC`);
  pdfDoc.setAuthor(BRAND.legalName);
  pdfDoc.setSubject("Customer Sales Order");

  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const page = pdfDoc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  page.drawRectangle({ x: 0, y: PAGE_HEIGHT - 78, width: PAGE_WIDTH, height: 78, color: GREEN_DARK });
  page.drawText("BANDIT WIRE LLC", { x: MARGIN, y: PAGE_HEIGHT - 36, size: 18, font: fontBold, color: WHITE });
  page.drawText("Nationwide delivery  ·  orders@banditwire.com  ·  banditwire.com", {
    x: MARGIN,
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

  let y = PAGE_HEIGHT - 110;
  const draw = (text: string, bold = false, size = 11, color = BLACK) => {
    const lines = wrapText(text, bold ? fontBold : font, size, PAGE_WIDTH - MARGIN * 2);
    for (const line of lines) {
      page.drawText(line, { x: MARGIN, y, size, font: bold ? fontBold : font, color });
      y -= size + 4;
    }
  };

  draw("Customer Sales Order", true, 16);
  y -= 6;
  draw(`Bill / ship to: ${[view.company, view.customer_name].filter(Boolean).join(" · ")}`);
  draw([view.delivery_address, view.delivery_city, view.delivery_state, view.delivery_zip].filter(Boolean).join(", "));
  draw(`Receiving: ${view.receiving_label}`);
  if (view.phone) draw(`Phone: ${view.phone}`);
  if (view.tax_exempt_note) draw(view.tax_exempt_note, false, 10, GRAY);
  y -= 8;
  draw("Wire", true, 12);
  for (const item of view.items) {
    const spec = [item.gauge ? `${item.gauge} ga` : null, item.length_ft ? `${item.length_ft} ft` : null, item.package_label]
      .filter(Boolean)
      .join(" · ");
    draw(`${item.quantity} × ${item.product_name}${spec ? ` (${spec})` : ""}`);
  }
  y -= 8;
  draw(
    `Delivered total: ${view.customer_delivered_total_cents != null ? formatUsdFromCents(view.customer_delivered_total_cents) : "Pending"}`,
    true,
    13
  );
  draw(`Terms: ${view.payment_terms}`);
  if (view.signed) {
    y -= 8;
    draw(`Accepted by ${view.sales_order_signed_by_name}, ${view.sales_order_signed_by_title}`, true);
    if (view.sales_order_signed_at) draw(`Signed ${view.sales_order_signed_at}`, false, 10, GRAY);
  }

  const bytes = await pdfDoc.save();
  const asText = Buffer.from(bytes).toString("latin1");
  if (customerFacingTextLeaks(asText)) {
    throw new Error("Sales Order PDF failed the privacy check.");
  }
  return bytes;
}
