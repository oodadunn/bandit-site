/**
 * Stripe Invoice and embedded PaymentIntent checkout for Sales Orders.
 * Card and ACH stay available through the existing Stripe account settings.
 * Raw card or bank numbers never touch Bandit Wire servers.
 */
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import {
  getOpsOrder,
  getOpsOrderByPaymentIntentId,
  salesOrderPaymentRequired,
  updateOpsOrder,
  type WireOpsOrder,
} from "@/lib/order-to-cash";
import { publicBanditSku } from "@/lib/bandit-sku";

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
      .map((item) => `${item.quantity} × ${publicBanditSku(item.product_id) || item.product_id}`)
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

async function findOrCreateSalesOrderCustomer(order: WireOpsOrder): Promise<string> {
  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe is not configured.");
  if (order.stripe_customer_id) return order.stripe_customer_id;
  if (!order.email) throw new Error("Customer email is missing.");

  const existing = await stripe.customers.list({ email: order.email, limit: 1 });
  if (existing.data[0]?.id) return existing.data[0].id;

  const customer = await stripe.customers.create({
    email: order.email,
    name: order.company || order.customer_name || undefined,
    phone: order.phone || undefined,
    metadata: {
      wire_order_id: order.id,
      sales_order_number: order.sales_order_number || "",
    },
  });
  return customer.id;
}

function paymentIntentReusable(intent: Stripe.PaymentIntent, amount: number): boolean {
  if (intent.amount !== amount) return false;
  return ["requires_payment_method", "requires_confirmation", "requires_action", "processing"].includes(intent.status);
}

export async function createSalesOrderPaymentIntent(orderId: string): Promise<{
  order: WireOpsOrder;
  clientSecret: string;
  paymentIntentId: string;
}> {
  const order = await getOpsOrder(orderId);
  if (!order) throw new Error("Order not found.");
  if (!salesOrderPaymentRequired(order) && (order.paid_at || order.stripe_payment_status === "paid")) {
    throw new Error("This Sales Order is already paid.");
  }
  if (order.customer_delivered_total_cents == null) throw new Error("Customer delivered total is missing.");
  if (!order.email) throw new Error("Customer email is missing.");

  const stripe = getStripe();
  if (!stripe) throw new Error("Stripe is not configured.");

  const amount = order.customer_delivered_total_cents;
  if (order.stripe_payment_intent_id) {
    const existing = await stripe.paymentIntents.retrieve(order.stripe_payment_intent_id);
    if (existing.status === "succeeded") {
      const paid = await markSalesOrderPaidFromPaymentIntent(existing);
      throw Object.assign(new Error("This Sales Order is already paid."), { order: paid });
    }
    if (paymentIntentReusable(existing, amount) && existing.client_secret) {
      return { order, clientSecret: existing.client_secret, paymentIntentId: existing.id };
    }
    if (!["canceled", "succeeded"].includes(existing.status)) {
      await stripe.paymentIntents.cancel(existing.id).catch(() => undefined);
    }
  }

  const customerId = await findOrCreateSalesOrderCustomer(order);
  const baseParams: Stripe.PaymentIntentCreateParams = {
    amount,
    currency: "usd",
    customer: customerId,
    description: `Bandit Wire LLC Sales Order ${order.sales_order_number}`,
    receipt_email: order.email,
    metadata: {
      wire_order_id: order.id,
      sales_order_number: order.sales_order_number || "",
    },
  };
  let intent: Stripe.PaymentIntent;
  try {
    intent = await stripe.paymentIntents.create({
      ...baseParams,
      automatic_payment_methods: { enabled: true },
      allowed_payment_method_types: ["card", "us_bank_account"],
      payment_method_options: {
        us_bank_account: {
          verification_method: "automatic",
        },
      },
    });
  } catch (error) {
    console.error("Sales Order PaymentIntent card+ACH create failed, retrying with automatic methods", error);
    intent = await stripe.paymentIntents.create({
      ...baseParams,
      automatic_payment_methods: { enabled: true },
    });
  }
  if (!intent.client_secret) throw new Error("Stripe did not return a PaymentIntent client secret.");

  const updated = await updateOpsOrder(order.id, {
    stripe_payment_intent_id: intent.id,
    stripe_customer_id: customerId,
    stripe_payment_status: intent.status,
  });
  return { order: updated, clientSecret: intent.client_secret, paymentIntentId: intent.id };
}

function paymentMethodTypeFromIntent(intent: Stripe.PaymentIntent): string | null {
  const method = intent.payment_method;
  if (method && typeof method !== "string" && method.type) return method.type;
  if (intent.payment_method_types?.includes("us_bank_account") && intent.status === "processing") {
    return "us_bank_account";
  }
  return intent.payment_method_types?.[0] ?? null;
}

export async function markSalesOrderPaidFromPaymentIntent(intent: {
  id: string;
  status?: string | null;
  metadata?: Record<string, string> | null;
  payment_method?: string | Stripe.PaymentMethod | null;
  payment_method_types?: string[] | null;
}): Promise<WireOpsOrder | null> {
  let order = await getOpsOrderByPaymentIntentId(intent.id);
  if (!order && intent.metadata?.wire_order_id) {
    order = await getOpsOrder(intent.metadata.wire_order_id);
  }
  if (!order) return null;

  const status = intent.status || "";
  const methodType =
    intent.payment_method && typeof intent.payment_method !== "string"
      ? intent.payment_method.type
      : paymentMethodTypeFromIntent(intent as Stripe.PaymentIntent);

  if (status === "succeeded") {
    const paid = await updateOpsOrder(order.id, {
      stripe_payment_intent_id: intent.id,
      stripe_payment_status: "paid",
      stripe_payment_method_type: methodType,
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

  if (status === "processing" || status === "requires_action") {
    return updateOpsOrder(order.id, {
      stripe_payment_intent_id: intent.id,
      stripe_payment_status: status === "processing" ? "processing" : status,
      stripe_payment_method_type: methodType || "us_bank_account",
    });
  }

  if (status === "requires_payment_method" || status === "canceled") {
    return updateOpsOrder(order.id, {
      stripe_payment_intent_id: intent.id,
      stripe_payment_status: status === "canceled" ? "unpaid" : order.stripe_payment_status,
    });
  }

  return updateOpsOrder(order.id, {
    stripe_payment_intent_id: intent.id,
    stripe_payment_status: status || order.stripe_payment_status,
    stripe_payment_method_type: methodType,
  });
}

export async function syncSalesOrderPaymentIntent(paymentIntentId: string): Promise<WireOpsOrder | null> {
  const stripe = getStripe();
  if (!stripe) return null;
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId, { expand: ["payment_method"] });
  return markSalesOrderPaidFromPaymentIntent(intent);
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
