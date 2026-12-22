import { NextRequest, NextResponse } from "next/server";
import { getOpsOrderByToken } from "@/lib/order-to-cash";
import { generateSalesOrderPdf } from "@/lib/sales-order-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await getOpsOrderByToken(token);
  if (!order || !order.sales_order_number) {
    return NextResponse.json({ ok: false, error: "Sales Order not found." }, { status: 404 });
  }
  const pdfBytes = await generateSalesOrderPdf(order);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${order.sales_order_number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
