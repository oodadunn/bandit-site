import { NextRequest, NextResponse } from "next/server";
import { findVendorForAuthUser, getVendorPortalUser } from "@/lib/vendor-portal-auth";
import { getVendorPortalPurchaseOrder } from "@/lib/vendor-portal";
import { generatePurchaseOrderPdf } from "@/lib/po-pdf";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const user = await getVendorPortalUser(token);
  if (!user?.email) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const vendor = await findVendorForAuthUser({ userId: user.id, email: user.email });
  if (!vendor) {
    return NextResponse.json({ ok: false, error: "No vendor portal is linked to this email." }, { status: 403 });
  }
  const { id } = await context.params;
  const order = await getVendorPortalPurchaseOrder(vendor, id);
  if (!order) return NextResponse.json({ ok: false, error: "Purchase order not found." }, { status: 404 });

  const pdfBytes = await generatePurchaseOrderPdf(order);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${order.po_number}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
}
