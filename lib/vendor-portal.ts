/**
 * Authenticated Vendor Portal views.
 * Never returns draft purchase orders or internal payment references.
 */
import {
  getPurchaseOrder,
  isVendorVisiblePurchaseOrder,
  listPurchaseOrdersForVendor,
  type PurchaseOrderRecord,
  type PurchaseOrderShipTo,
  type VendorRecord,
} from "@/lib/purchase-orders";
import { getOpsOrder, listOpsOrders, type WireOpsOrder } from "@/lib/order-to-cash";
import { submitPublicVendorTracking, toVendorTrackingPublicView } from "@/lib/vendor-tracking-link";
import { vendorRemittanceMethodLabel } from "@/lib/vendor-onboarding-shared";
import type { VendorPortalPurchaseOrder, VendorPortalView } from "@/lib/vendor-portal-shared";

export type { VendorPortalPurchaseOrder, VendorPortalView };

function formatShipTo(shipTo: PurchaseOrderShipTo): string {
  return [
    shipTo.company || shipTo.name,
    shipTo.line1,
    shipTo.line2,
    [shipTo.city, shipTo.state, shipTo.postal_code].filter(Boolean).join(", "),
  ]
    .filter(Boolean)
    .join(" · ");
}

export function vendorFacingPaymentStatus(status: PurchaseOrderRecord["status"]): string {
  if (status === "paid") return "Paid";
  if (status === "scheduled_mercury") return "Payment scheduled";
  if (status === "sent") return "Sent";
  return "Sent";
}

async function opsOrderForPurchaseOrder(order: PurchaseOrderRecord): Promise<WireOpsOrder | null> {
  if (order.order_id) {
    const byId = await getOpsOrder(order.order_id);
    if (byId) return byId;
  }
  const orders = await listOpsOrders(null, { archived: "include" });
  return orders.find((row) => row.vendor_purchase_order_id === order.id) ?? null;
}

async function toPortalPurchaseOrder(order: PurchaseOrderRecord): Promise<VendorPortalPurchaseOrder> {
  const ops = await opsOrderForPurchaseOrder(order);
  const trackingView = ops ? toVendorTrackingPublicView(ops, order.po_number) : null;
  return {
    id: order.id,
    po_number: order.po_number,
    order_date: (order.sent_at || order.created_at).slice(0, 10),
    ship_to: formatShipTo(order.ship_to) || "See PO PDF",
    line_items: order.line_items.map((item) => ({
      sku: item.sku,
      description: item.description,
      quantity: item.qty,
      line_total_cents: item.line_total_cents,
    })),
    total_cents: order.total_cents,
    payment_status: vendorFacingPaymentStatus(order.status),
    due_date: order.due_date,
    tracking: trackingView
      ? {
          open: trackingView.open,
          closed_message: trackingView.closed_message,
          carrier_name: trackingView.submitted?.carrier_name ?? null,
          pro_bol_number: trackingView.submitted?.pro_bol_number ?? null,
          tracking_url: trackingView.submitted?.tracking_url ?? null,
          ship_date: trackingView.submitted?.ship_date ?? null,
        }
      : null,
  };
}

export async function loadVendorPortalView(vendor: VendorRecord): Promise<VendorPortalView> {
  const orders = await listPurchaseOrdersForVendor(vendor.id);
  const purchase_orders = await Promise.all(orders.map((order) => toPortalPurchaseOrder(order)));
  return {
    vendor: {
      id: vendor.id,
      company_name: vendor.name,
      dba_name: vendor.dba_name,
      contact_name: vendor.contact_name,
      email: vendor.email,
      phone: vendor.phone,
      remit_email: vendor.remit_email,
      payment_terms: vendor.payment_terms,
      remittance_method: vendorRemittanceMethodLabel(vendor.remittance_method),
      warehouse_zips: vendor.warehouse_zips,
      lead_time_days: vendor.lead_time_days,
      product_lines: vendor.product_lines,
      onboarding_status: vendor.onboarding_status,
    },
    purchase_orders,
  };
}

export async function getVendorPortalPurchaseOrder(
  vendor: VendorRecord,
  purchaseOrderId: string
): Promise<PurchaseOrderRecord | null> {
  const order = await getPurchaseOrder(purchaseOrderId);
  if (!order || order.vendor_id !== vendor.id || !isVendorVisiblePurchaseOrder(order)) return null;
  return order;
}

export async function submitVendorPortalTracking(
  vendor: VendorRecord,
  purchaseOrderId: string,
  input: { carrier_name?: unknown; pro_bol_number?: unknown; tracking_url?: unknown; ship_date?: unknown }
): Promise<{ ok: true; tracking: VendorPortalPurchaseOrder["tracking"] } | { ok: false; status: number; error: string }> {
  const order = await getVendorPortalPurchaseOrder(vendor, purchaseOrderId);
  if (!order) return { ok: false, status: 404, error: "Purchase order not found." };
  const ops = await opsOrderForPurchaseOrder(order);
  if (!ops?.vendor_tracking_token) {
    return { ok: false, status: 400, error: "Tracking is not open for this purchase order yet." };
  }
  const result = await submitPublicVendorTracking(ops.vendor_tracking_token, input);
  if (!result.ok) return result;
  return {
    ok: true,
    tracking: {
      open: result.view.open,
      closed_message: result.view.closed_message,
      carrier_name: result.view.submitted?.carrier_name ?? null,
      pro_bol_number: result.view.submitted?.pro_bol_number ?? null,
      tracking_url: result.view.submitted?.tracking_url ?? null,
      ship_date: result.view.submitted?.ship_date ?? null,
    },
  };
}
