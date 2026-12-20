import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  getPurchaseOrder,
  isPurchaseOrderStatus,
  updatePurchaseOrder,
  type PurchaseOrderPatch,
} from "@/lib/purchase-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const order = await getPurchaseOrder(id);
  if (!order) return NextResponse.json({ ok: false, error: "Purchase order not found." }, { status: 404 });
  return NextResponse.json({ ok: true, order });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const existing = await getPurchaseOrder(id);
  if (!existing) return NextResponse.json({ ok: false, error: "Purchase order not found." }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as PurchaseOrderPatch;
  if (body.status && !isPurchaseOrderStatus(body.status)) {
    return NextResponse.json({ ok: false, error: "Invalid status." }, { status: 400 });
  }
  if (body.status === "draft" && existing.status !== "draft") {
    return NextResponse.json({ ok: false, error: "Sent purchase orders cannot return to draft." }, { status: 400 });
  }

  try {
    const order = await updatePurchaseOrder(existing.id, {
      status: body.status,
      payment_terms: body.payment_terms,
      due_date: body.due_date,
      mercury_payment_ref: body.mercury_payment_ref,
      drive_file_id: body.drive_file_id,
      drive_web_view_link: body.drive_web_view_link,
      notes: body.notes,
      freight_cents: body.freight_cents,
      vendor_email: body.vendor_email,
    });
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    console.error("update purchase order failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to update purchase order." },
      { status: 500 }
    );
  }
}
