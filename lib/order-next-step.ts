export type WorkspaceTab = "rfqs" | "customer" | "billing" | "shipping";

export type OrderNextStep = {
  message: string;
  tab: WorkspaceTab;
  actionLabel: string;
};

const QUOTE_SENT_STATUSES = new Set([
  "customer_quoted",
  "sales_order_signed",
  "po_issued",
  "paid",
  "in_transit",
  "delivered",
  "vendor_paid",
]);

export function defaultTabForOpsStatus(status: string): WorkspaceTab {
  if (["vendor_quoted", "customer_quoted", "sales_order_signed"].includes(status)) return "customer";
  if (["po_issued", "paid", "delivered", "vendor_paid"].includes(status)) return "billing";
  if (status === "in_transit") return "shipping";
  return "rfqs";
}

export function orderNextStep(
  status: string,
  extras?: { vendor_purchase_order_id?: string | null }
): OrderNextStep {
  if (status === "paid" && !extras?.vendor_purchase_order_id) {
    return {
      message: "Next step: Create Vendor PO",
      tab: "billing",
      actionLabel: "Create Vendor PO",
    };
  }
  switch (status) {
    case "quote_requested":
      return {
        message: "Next step: Send freight RFQs to vendors",
        tab: "rfqs",
        actionLabel: "Open Vendor RFQs",
      };
    case "vendor_freight_requested":
      return {
        message: "Next step: Log vendor freight quotes and select a winning vendor",
        tab: "rfqs",
        actionLabel: "Open Vendor RFQs",
      };
    case "vendor_quoted":
      return {
        message: "Next step: Review margin and email Quote & Sales Order to customer",
        tab: "customer",
        actionLabel: "Open Customer Quote",
      };
    case "customer_quoted":
      return {
        message: "Next step: Waiting for customer acceptance and payment on the Sales Order",
        tab: "customer",
        actionLabel: "Open Customer Quote",
      };
    case "sales_order_signed":
      return {
        message: "Next step: Confirm payment, then issue the vendor PO",
        tab: "billing",
        actionLabel: "Open PO & Billing",
      };
    case "po_issued":
      return {
        message: "Next step: Send the Stripe payment link and wait for payment",
        tab: "billing",
        actionLabel: "Open PO & Billing",
      };
    case "paid":
      return {
        message: "Next step: Add tracking and send the shipped update",
        tab: "shipping",
        actionLabel: "Open Shipping",
      };
    case "in_transit":
      return {
        message: "Next step: Confirm delivery and send the delivered confirmation",
        tab: "shipping",
        actionLabel: "Open Shipping",
      };
    case "delivered":
      return {
        message: "Next step: Mark the vendor as paid",
        tab: "billing",
        actionLabel: "Open PO & Billing",
      };
    case "vendor_paid":
      return {
        message: "Next step: Order complete",
        tab: "shipping",
        actionLabel: "Open Shipping",
      };
    default:
      return {
        message: "Next step: Review this order",
        tab: "rfqs",
        actionLabel: "Open Vendor RFQs",
      };
  }
}

export function customerQuoteWasSent(order: {
  ops_status: string;
  customer_quote_sent_at?: string | null;
  sales_order_token?: string | null;
}): boolean {
  return Boolean(order.customer_quote_sent_at) || QUOTE_SENT_STATUSES.has(order.ops_status);
}

export function salesOrderEsignCopy(order: {
  ops_status: string;
  sales_order_signed_at: string | null;
  customer_quote_sent_at?: string | null;
  sales_order_token?: string | null;
}): string {
  if (order.sales_order_signed_at) {
    return `Signed ${new Date(order.sales_order_signed_at).toLocaleString()}`;
  }
  if (customerQuoteWasSent(order)) return "Waiting for customer signature";
  return "Sales Order: Not sent yet — click Email Quote & Sales Order Link to Customer below.";
}
