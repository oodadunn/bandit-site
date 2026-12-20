import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getPurchaseOrder } from "@/lib/purchase-orders";
import { generatePurchaseOrderPdf } from "@/lib/po-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  const order = await getPurchaseOrder(id);
  if (!order) return NextResponse.json({ ok: false, error: "Purchase order not found." }, { status: 404 });

  const pdfBytes = await generatePurchaseOrderPdf(order);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${order.po_number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
