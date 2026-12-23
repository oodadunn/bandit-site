import type { AdminNavCounts } from "@/lib/admin-nav";
import { listOpsOrderNavRows, type OpsOrderNavRow } from "@/lib/order-to-cash";
import {
  listPurchaseOrderNavRows,
  listVendorNavRows,
  type PurchaseOrderNavRow,
  type VendorNavRow,
} from "@/lib/purchase-orders";

/** Pre-fulfillment ops statuses that still need Jason's attention. */
export const ACTIONABLE_OPS_STATUSES = [
  "quote_requested",
  "vendor_freight_requested",
  "vendor_quoted",
  "customer_quoted",
  "sales_order_signed",
  "po_issued",
  "paid",
] as const;

const ACTIONABLE_OPS_STATUS_SET = new Set<string>(ACTIONABLE_OPS_STATUSES);

const CLOSED_ORDER_STATUSES = new Set(["canceled", "cancelled"]);

/** Draft or unpaid POs that are still open. Paid and void POs are done. */
export const ACTIONABLE_PO_STATUSES = ["draft", "sent", "scheduled_mercury"] as const;

const ACTIONABLE_PO_STATUS_SET = new Set<string>(ACTIONABLE_PO_STATUSES);

export function isActionableOpsOrder(order: OpsOrderNavRow): boolean {
  if (order.archived_at) return false;
  const recordStatus = (order.status || "").trim().toLowerCase();
  if (CLOSED_ORDER_STATUSES.has(recordStatus)) return false;
  return ACTIONABLE_OPS_STATUS_SET.has(order.ops_status || "");
}

export function countActionableOrders(orders: OpsOrderNavRow[]): number {
  return orders.filter(isActionableOpsOrder).length;
}

export function isActionablePurchaseOrder(order: PurchaseOrderNavRow): boolean {
  return ACTIONABLE_PO_STATUS_SET.has(order.status || "");
}

export function countActionablePurchaseOrders(orders: PurchaseOrderNavRow[]): number {
  return orders.filter(isActionablePurchaseOrder).length;
}

export function countPendingVendors(vendors: VendorNavRow[]): number {
  return vendors.filter((vendor) => vendor.onboarding_status === "pending").length;
}

async function safeCount(load: () => Promise<number>): Promise<number> {
  try {
    const count = await load();
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0;
  } catch (error) {
    console.error("admin nav count failed", error);
    return 0;
  }
}

export async function getAdminNavCounts(): Promise<AdminNavCounts> {
  const [orders, purchaseOrders, vendors] = await Promise.all([
    safeCount(async () => countActionableOrders(await listOpsOrderNavRows())),
    safeCount(async () => countActionablePurchaseOrders(await listPurchaseOrderNavRows())),
    safeCount(async () => countPendingVendors(await listVendorNavRows())),
  ]);
  return { orders, purchaseOrders, vendors };
}
