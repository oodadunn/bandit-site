import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  createPurchaseOrder,
  listPurchaseOrders,
  listVendors,
  summarizePurchaseOrders,
  type PurchaseOrderDraftInput,
  type PurchaseOrderShipTo,
} from "@/lib/purchase-orders";
import { generatePurchaseOrderPdf } from "@/lib/po-pdf";
import { archivePurchaseOrderPdf } from "@/lib/po-drive";
import { syncVendorsWithMercury } from "@/lib/mercury-vendor-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

export async function GET(request: NextRequest) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  try {
    const status = request.nextUrl.searchParams.get("status");
    const vendor = request.nextUrl.searchParams.get("vendor");
    const mercury = await syncVendorsWithMercury({ force: true });
    const [orders, allOrders, vendors] = await Promise.all([
      listPurchaseOrders({ status, vendor }),
      listPurchaseOrders(),
      listVendors(),
    ]);
    return NextResponse.json({
      ok: true,
      orders,
      vendors,
      mercury,
      summary: summarizePurchaseOrders(allOrders),
    });
  } catch (error) {
    console.error("list purchase orders failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to list purchase orders." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  try {
    const body = (await request.json().catch(() => ({}))) as PurchaseOrderDraftInput & {
      ship_to?: PurchaseOrderShipTo;
    };
    const items = Array.isArray(body.items) ? body.items : [];
    const created = await createPurchaseOrder({
      vendor_id: body.vendor_id,
      vendor_name: body.vendor_name,
      vendor_email: body.vendor_email,
      ship_to: body.ship_to ?? {},
      items,
      freight_cents: body.freight_cents ?? 0,
      payment_terms: body.payment_terms,
      notes: body.notes,
      order_id: body.order_id,
      stripe_session_id: body.stripe_session_id,
      stripe_invoice_id: body.stripe_invoice_id,
    });
    try {
      const pdfBytes = await generatePurchaseOrderPdf(created.order);
      await archivePurchaseOrderPdf(created.order, pdfBytes);
    } catch (error) {
      console.error("manual PO archive hook failed", error);
    }
    return NextResponse.json({ ok: true, created: created.created, order: created.order });
  } catch (error) {
    console.error("create purchase order failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to create purchase order." },
      { status: 400 }
    );
  }
}
