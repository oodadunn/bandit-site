import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getOpsOrder, listOpsOrderActivity, updateOpsOrder, type OpsOrderPatch } from "@/lib/order-to-cash";
import { vendorTrackingUrl } from "@/lib/vendor-tracking-link";
import { syncOpsOrderDealBestEffort } from "@/lib/attio-order-sync";
import { buildVendorFreightRequestDraft } from "@/lib/order-to-cash-emails";
import { listVendors } from "@/lib/purchase-orders";
import { listVendorRfqViews } from "@/lib/vendor-rfqs";
import { isPriority1Configured } from "@/lib/freight/priority1";
import { listPriority1FreightQuotes } from "@/lib/freight/shadow-quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const order = await getOpsOrder(id);
  if (!order) return NextResponse.json({ ok: false, error: "Order not found." }, { status: 404 });
  const vendors = await listVendors();
  const requestedVendorId = request.nextUrl.searchParams.get("vendor_id");
  const vendor =
    vendors.find((row) => row.id === requestedVendorId) ??
    vendors.find((row) => row.id === order.vendor_id) ??
    vendors[0] ??
    null;
  const draft = buildVendorFreightRequestDraft(order, vendor);
  const rfqs = await listVendorRfqViews(order);
  const activity = await listOpsOrderActivity(order.id);
  const trackingLink = order.vendor_tracking_token ? vendorTrackingUrl(order.vendor_tracking_token) : null;
  const priority1Quotes = await listPriority1FreightQuotes(order.id);
  const savedBody = order.vendor_freight_email_body || "";
  const staleDraft = /Hello Amanda|wire \+ freight|delivered pricing/i.test(savedBody);
  const useSavedDraft = !requestedVendorId || requestedVendorId === order.vendor_id;
  return NextResponse.json({
    ok: true,
    order,
    vendors,
    rfqs,
    activity,
    trackingLink,
    priority1: {
      configured: isPriority1Configured(),
      quotes: priority1Quotes,
    },
    freightDraft: {
      subject: useSavedDraft && !staleDraft ? order.vendor_freight_email_subject || draft.subject : draft.subject,
      text: useSavedDraft && !staleDraft ? savedBody || draft.text : draft.text,
    },
  });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const existing = await getOpsOrder(id);
  if (!existing) return NextResponse.json({ ok: false, error: "Order not found." }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as OpsOrderPatch;
  try {
    const order = await updateOpsOrder(existing.id, body);
    await syncOpsOrderDealBestEffort(order);
    return NextResponse.json({ ok: true, order });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to update order." },
      { status: 400 }
    );
  }
}
