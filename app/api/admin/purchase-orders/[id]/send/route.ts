import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getPurchaseOrder, updatePurchaseOrder } from "@/lib/purchase-orders";
import { sendPurchaseOrderToVendor } from "@/lib/po-notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  const order = await getPurchaseOrder(id);
  if (!order) return NextResponse.json({ ok: false, error: "Purchase order not found." }, { status: 404 });
  if (order.status === "void") {
    return NextResponse.json({ ok: false, error: "Void purchase orders cannot be emailed." }, { status: 400 });
  }

  const sent = await sendPurchaseOrderToVendor(order);
  if (!sent.ok) {
    return NextResponse.json({ ok: false, error: sent.error || "Unable to email vendor." }, { status: 400 });
  }

  const updated = await updatePurchaseOrder(order.id, {
    status: order.status === "draft" ? "sent" : order.status,
    resend_email_id: sent.emailId ?? order.resend_email_id,
    sent_at: new Date().toISOString(),
  });
  return NextResponse.json({ ok: true, order: updated, emailId: sent.emailId ?? null });
}
