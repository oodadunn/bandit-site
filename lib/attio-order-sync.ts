/**
 * Best-effort Attio Deal sync for Order-to-Cash.
 * Never throws to callers; quote, e-sign, admin, and Stripe flows keep going.
 */
import {
  dealNoteEventFromOpsStatus,
  syncWireOrderDealToAttio,
  type AttioDealNoteEvent,
} from "@/lib/attio";
import { persistAttioDealId, type WireOpsOrder } from "@/lib/order-to-cash";

export type AttioDealOrderSnapshot = Pick<
  WireOpsOrder,
  | "id"
  | "sales_order_number"
  | "company"
  | "customer_name"
  | "email"
  | "phone"
  | "product_subtotal"
  | "customer_delivered_total_cents"
  | "ops_status"
  | "attio_deal_id"
  | "sales_order_signed_by_name"
  | "sales_order_signed_by_title"
  | "carrier_name"
  | "pro_bol_number"
>;

export async function syncOpsOrderDealBestEffort(
  order: AttioDealOrderSnapshot,
  noteEvent?: AttioDealNoteEvent | null
): Promise<void> {
  try {
    const result = await syncWireOrderDealToAttio({
      orderId: order.id,
      salesOrderNumber: order.sales_order_number,
      companyName: order.company,
      customerName: order.customer_name,
      email: order.email,
      phone: order.phone,
      productSubtotal: order.product_subtotal,
      deliveredTotalCents: order.customer_delivered_total_cents,
      opsStatus: order.ops_status,
      attioDealId: order.attio_deal_id,
      signerName: order.sales_order_signed_by_name,
      signerTitle: order.sales_order_signed_by_title,
      carrierName: order.carrier_name,
      proBolNumber: order.pro_bol_number,
      noteEvent: noteEvent === undefined ? dealNoteEventFromOpsStatus(order.ops_status) : noteEvent,
    });
    if (result.dealId && result.dealId !== order.attio_deal_id) {
      await persistAttioDealId(order.id, result.dealId);
    }
  } catch (error) {
    console.error("Attio order deal sync failed", error);
  }
}
