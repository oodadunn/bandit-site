import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { cadenceLabel } from "@/lib/auto-delivery";
import {
  handleCheckoutWebhookSession,
  type CheckoutWebhookEventType,
} from "@/lib/checkout-fulfillment";
import { CheckoutFulfillmentInProgressError } from "@/lib/checkout-fulfillment-store";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { formatUsdFromCents } from "@/lib/pricing";
import { getSiteBaseUrl, getStripe, getStripeWebhookSecret } from "@/lib/stripe";
import { createPostponeToken } from "@/lib/subscription-token";
import { loadSubscriptionSummary, nextChargeUnix } from "@/lib/subscription-summary";
import { createPurchaseOrderFromInvoice } from "@/lib/purchase-orders";
import { notifyAdminOfDraftPurchaseOrder } from "@/lib/po-notify";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const subscription = invoice.parent?.subscription_details?.subscription;
  if (!subscription) return null;
  return typeof subscription === "string" ? subscription : subscription.id;
}

async function handleInvoiceUpcoming(invoice: Stripe.Invoice) {
  const stripe = getStripe();
  if (!stripe) return;

  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!subscriptionId) return;

  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  const summary = await loadSubscriptionSummary(subscriptionId);
  const customerEmail =
    invoice.customer_email ||
    summary?.customerEmail ||
    "";
  if (!customerEmail) return;

  const nextUnix = nextChargeUnix(subscription) || invoice.next_payment_attempt || invoice.period_end;
  const shipDate = nextUnix ? new Date(nextUnix * 1000).toUTCString() : "the scheduled date";
  const exp = Math.floor(Date.now() / 1000) + 10 * 24 * 60 * 60;
  const token = createPostponeToken({
    subscriptionId,
    customerEmail,
    exp,
  });
  const postponeUrl = token ? `${getSiteBaseUrl()}/postpone?token=${encodeURIComponent(token)}` : `${getSiteBaseUrl()}/postpone`;
  const sku = subscription.metadata?.sku || summary?.sku || "your saved SKU";
  const quantity = subscription.metadata?.quantity || summary?.quantity || "";
  const items = subscription.metadata?.items || `${sku} × ${quantity}`;
  const total = invoice.amount_due != null ? formatUsdFromCents(invoice.amount_due) : summary?.amountLabel || "";
  const cadence = cadenceLabel(subscription.metadata?.cadence, Number(subscription.metadata?.custom_weeks) || null);

  const text = [
    "Your next Bandit Wire auto-delivery is coming up.",
    `SKU / items: ${items}`,
    quantity ? `Quantity: ${quantity}` : null,
    `Cadence: ${cadence}`,
    total ? `Wire total (before freight): ${total}` : null,
    `Scheduled ship / charge date: ${shipDate}`,
    "",
    `Postpone this shipment: ${postponeUrl}`,
    "",
    "If you take no action, the order ships automatically on schedule using your saved payment method.",
  ]
    .filter(Boolean)
    .join("\n");

  await sendEmail({
    to: customerEmail,
    subject: "Postpone option: your Bandit Wire shipment is 7 days away",
    text,
    html: wrapEmailHtml(
      "Your shipment is 7 days away",
      `<p>Your next Bandit Wire auto-delivery is scheduled for <strong>${shipDate}</strong>.</p>
       <p>If you take no action, the order ships automatically on schedule using your saved payment method.</p>`,
      {
        items: [{ sku, name: items }],
        cards: [
          {
            title: "Upcoming shipment",
            rows: [
              { label: "Items", value: items },
              { label: "Quantity", value: quantity },
              { label: "Cadence", value: cadence },
              { label: "Wire total", value: total ? `${total} before freight` : null },
              { label: "Ship / charge date", value: shipDate },
            ],
          },
        ],
        cta: { href: postponeUrl, label: "Postpone This Shipment" },
      }
    ),
    tags: ["pre-shipment-reminder"],
    from: "Bandit Wire Orders <orders@banditwire.com>",
    replyTo: "jason@banditwire.com",
  });
}

async function handleInvoicePaid(invoice: Stripe.Invoice) {
  const subscriptionId = invoiceSubscriptionId(invoice);

  let sku = "";
  let quantity = "";
  let cadence = "";
  let items = "";
  if (subscriptionId) {
    const summary = await loadSubscriptionSummary(subscriptionId);
    sku = summary?.sku || "";
    quantity = summary?.quantity || "";
    cadence = summary?.cadence || "";
    items = summary?.itemsJson || "";
  }

  const shippingAddress = invoice.customer_shipping?.address || invoice.customer_address;
  const shipTo = shippingAddress
    ? [
        invoice.customer_shipping?.name || invoice.customer_name,
        shippingAddress.line1,
        shippingAddress.line2,
        shippingAddress.city,
        shippingAddress.state,
        shippingAddress.postal_code,
      ]
        .filter(Boolean)
        .join(", ")
    : "See Stripe invoice";

  const text = [
    "Invoice paid — dispatch this Bandit Wire order.",
    `Invoice: ${invoice.id}`,
    `Customer: ${invoice.customer_name || ""} <${invoice.customer_email || ""}>`,
    `Ship to: ${shipTo}`,
    sku ? `SKU: ${sku}` : null,
    quantity ? `Quantity: ${quantity}` : null,
    items ? `Items: ${items}` : null,
    cadence ? `Cadence: ${cadence}` : null,
    invoice.amount_paid != null ? `Amount paid: ${formatUsdFromCents(invoice.amount_paid)}` : null,
    subscriptionId ? `Subscription: ${subscriptionId}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  await sendEmail({
    to: orderNotifyEmail(),
    subject: `Bandit Wire dispatch alert: invoice ${invoice.id}`,
    text,
    html: wrapEmailHtml("Dispatch alert", `<p>Invoice paid — dispatch this Bandit Wire order.</p>`, {
      items: [{ sku, name: items || sku }],
      cards: [
        {
          title: "Paid invoice",
          rows: [
            { label: "Invoice", value: invoice.id },
            { label: "Customer", value: `${invoice.customer_name || ""} <${invoice.customer_email || ""}>` },
            { label: "Ship to", value: shipTo },
            { label: "SKU", value: sku },
            { label: "Quantity", value: quantity },
            { label: "Items", value: items },
            { label: "Cadence", value: cadence },
            { label: "Amount paid", value: invoice.amount_paid != null ? formatUsdFromCents(invoice.amount_paid) : null },
          ],
        },
      ],
    }),
    tags: ["invoice-paid"],
  });

  try {
    const { markSalesOrderPaidFromInvoice } = await import("@/lib/sales-order-stripe");
    await markSalesOrderPaidFromInvoice(invoice);
  } catch (error) {
    console.error("Sales Order payment sync failed", error);
  }

  try {
    const po = await createPurchaseOrderFromInvoice(invoice);
    if (po?.created) {
      await notifyAdminOfDraftPurchaseOrder(po.order);
    }
  } catch (error) {
    console.error("Purchase order creation after invoice.paid failed", error);
  }
}

async function handleSalesOrderPaymentIntent(intent: Stripe.PaymentIntent) {
  if (!intent.metadata?.wire_order_id && !intent.metadata?.sales_order_number) return;
  try {
    const { markSalesOrderPaidFromPaymentIntent } = await import("@/lib/sales-order-stripe");
    await markSalesOrderPaidFromPaymentIntent(intent);
  } catch (error) {
    console.error("Sales Order PaymentIntent sync failed", error);
  }
}

function isCheckoutWebhookEvent(type: string): type is CheckoutWebhookEventType {
  return (
    type === "checkout.session.completed" ||
    type === "checkout.session.async_payment_succeeded" ||
    type === "checkout.session.async_payment_failed"
  );
}

export async function POST(request: NextRequest) {
  const stripe = getStripe();
  const webhookSecret = getStripeWebhookSecret();
  if (!stripe || !webhookSecret) {
    return NextResponse.json({ ok: false, error: "Stripe webhook is not configured." }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ ok: false, error: "Missing Stripe signature." }, { status: 400 });
  }

  const rawBody = await request.text();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    console.error("stripe webhook signature failed", error);
    return NextResponse.json({ ok: false, error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    if (isCheckoutWebhookEvent(event.type)) {
      await handleCheckoutWebhookSession(event.type, event.data.object as Stripe.Checkout.Session);
    } else {
      switch (event.type) {
        case "invoice.upcoming":
          await handleInvoiceUpcoming(event.data.object as Stripe.Invoice);
          break;
        case "invoice.paid":
          await handleInvoicePaid(event.data.object as Stripe.Invoice);
          break;
        case "payment_intent.succeeded":
        case "payment_intent.processing":
        case "payment_intent.payment_failed":
          await handleSalesOrderPaymentIntent(event.data.object as Stripe.PaymentIntent);
          break;
        default:
          break;
      }
    }
  } catch (error) {
    if (error instanceof CheckoutFulfillmentInProgressError) {
      console.warn(error.message);
      return NextResponse.json({ ok: false, error: "Checkout fulfillment already in progress." }, { status: 409 });
    }
    console.error("stripe webhook handler failed", error);
    return NextResponse.json({ ok: false, error: "Webhook handler failed." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
