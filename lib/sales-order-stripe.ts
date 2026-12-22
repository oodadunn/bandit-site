/**
 * Stripe Invoice for a signed Sales Order.
 * Card and ACH stay available through the existing Stripe account settings.
 */
import { getStripe } from "@/lib/stripe";
import { getOpsOrder, updateOpsOrder, type WireOpsOrder } from "@/lib/order-to-cash";

export async function createAndSendSalesOrderInvoice(orderId: string): Promise<WireOpsOrder> {
  const order = await getOpsOrder(orderId);
  if (!order) throw new Error("Order not found.");
  if (!order.sales_order_signed_at) throw new Error("The customer must sign the Sales Order before invoicing.");
  if (!order.email) throw new Error("Customer email is missing.");
  if (order.customer_delivered_total_cents == null) throw new Error("Customer delivered total is missing.");
  if (order.stripe_invoice_id && order.stripe_invoice_url) return order;

  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe is not configured.");

  const customer = await stripe.customers.create({
    email: order.email,
    name: order.company || order.customer_name || undefined,
    phone: order.phone || undefined,
    metadata: {
      wire_order_id: order.id,
      sales_order_number: order.sales_order_number || "",
    },
  });

  const invoice = await stripe.invoices.create({
    customer: customer.id,
    collection_method: "send_invoice",
    days_until_due: 0,
    auto_advance: false,
    description: `Bandit Wire LLC Sales Order ${order.sales_order_number}`,
    metadata: {
      wire_order_id: order.id,
      sales_order_number: order.sales_order_number || "",
    },
  });

  await stripe.invoiceItems.create({
    customer: customer.id,
    invoice: invoice.id,
    amount: order.customer_delivered_total_cents,
    currency: "usd",
    description: `Delivered wire order ${order.sales_order_number} · ${order.items
      .map((item) => `${item.quantity} × ${item.product_id}`)
      .join(", ")}`,
  });

  const finalized = await stripe.invoices.finalizeInvoice(invoice.id);
  const sent = await stripe.invoices.sendInvoice(finalized.id);

  return updateOpsOrder(order.id, {
    stripe_invoice_id: sent.id,
    stripe_invoice_url: sent.hosted_invoice_url ?? finalized.hosted_invoice_url ?? null,
    stripe_payment_status: sent.status ?? "open",
  });
}

export async function markSalesOrderPaidFromInvoice(invoice: {
  id: string;
  status?: string | null;
  metadata?: Record<string, string> | null;
}): Promise<WireOpsOrder | null> {
  const { getOpsOrderByInvoiceId } = await import("@/lib/order-to-cash");
  let order = await getOpsOrderByInvoiceId(invoice.id);
  if (!order && invoice.metadata?.wire_order_id) {
    order = await getOpsOrder(invoice.metadata.wire_order_id);
  }
  if (!order) return null;
  const paid = await updateOpsOrder(order.id, {
    stripe_invoice_id: invoice.id,
    stripe_payment_status: invoice.status || "paid",
    paid_at: order.paid_at || new Date().toISOString(),
    ops_status: "paid",
  });
  try {
    const { syncOpsOrderDealBestEffort } = await import("@/lib/attio-order-sync");
    await syncOpsOrderDealBestEffort(paid, "paid");
  } catch (error) {
    console.error("Attio sales order paid sync failed", error);
  }
  return paid;
}
