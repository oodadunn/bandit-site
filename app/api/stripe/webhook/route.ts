import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { cadenceLabel } from "@/lib/auto-delivery";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { formatUsdFromCents } from "@/lib/pricing";
import { getSiteBaseUrl, getStripe, getStripeWebhookSecret } from "@/lib/stripe";
import { createPostponeToken } from "@/lib/subscription-token";
import { loadSubscriptionSummary, nextChargeUnix } from "@/lib/subscription-summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function companyFromSession(session: Stripe.Checkout.Session): string | null {
  const field = session.custom_fields?.find((f) => f.key === "company_name");
  return field?.text?.value?.trim() || null;
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const subscription = invoice.parent?.subscription_details?.subscription;
  if (!subscription) return null;
  return typeof subscription === "string" ? subscription : subscription.id;
}

function shippingSummary(session: Stripe.Checkout.Session): string {
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  if (!address) return "Shipping address collected in Stripe Checkout.";
  return [shipping?.name, address.line1, address.line2, address.city, address.state, address.postal_code, address.country]
    .filter(Boolean)
    .join(", ");
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session) {
  const email = session.customer_details?.email || session.customer_email || "";
  const mode = session.mode === "subscription" ? "Recurring auto-delivery" : "One-time order";
  const total = session.amount_total != null ? formatUsdFromCents(session.amount_total) : "See Stripe";
  const items = session.metadata?.items || `${session.metadata?.sku ?? ""} × ${session.metadata?.quantity ?? ""}`;
  const company = companyFromSession(session);
  const shipTo = shippingSummary(session);
  const phone = session.customer_details?.phone || "";

  const customerText = [
    `Thanks for your ${mode.toLowerCase()} with Bandit Wire.`,
    `Order total (wire only, before freight): ${total}`,
    `Items: ${items}`,
    session.mode === "subscription"
      ? "You will receive an email 7 days before every future shipment with a 1-click postpone option. If you take no action, the order ships automatically using your saved payment method."
      : "LTL freight is confirmed prior to dispatch or billed on a custom freight quote.",
  ].join("\n");

  if (email) {
    await sendEmail({
      to: email,
      subject: `Bandit Wire order confirmation (${session.id})`,
      text: customerText,
      html: wrapEmailHtml(
        "Order confirmation",
        `<p>${customerText.replace(/\n/g, "<br/>")}</p>`
      ),
      tags: ["order-confirmation"],
    });
  }

  const internalText = [
    `New ${mode}`,
    `Checkout session: ${session.id}`,
    `Payment status: ${session.payment_status}`,
    `Customer: ${session.customer_details?.name || ""} <${email}>`,
    company ? `Company: ${company}` : null,
    phone ? `Phone: ${phone}` : null,
    `Ship to: ${shipTo}`,
    `Items: ${items}`,
    `Cadence: ${session.metadata?.cadence_label || session.metadata?.cadence || "one_time"}`,
    `Wire total: ${total}`,
    `Stripe customer: ${typeof session.customer === "string" ? session.customer : session.customer?.id || ""}`,
    `Stripe subscription: ${typeof session.subscription === "string" ? session.subscription : session.subscription?.id || ""}`,
  ]
    .filter(Boolean)
    .join("\n");

  await sendEmail({
    to: orderNotifyEmail(),
    subject: `Bandit Wire fulfillment: ${mode} ${session.id}`,
    text: internalText,
    html: wrapEmailHtml("Fulfillment notification", `<pre style="white-space:pre-wrap;font-family:inherit;">${internalText}</pre>`),
    tags: ["fulfillment"],
  });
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
       <p>Items: ${items}<br/>Cadence: ${cadence}<br/>${total ? `Wire total (before freight): ${total}` : ""}</p>
       <p><a href="${postponeUrl}" style="display:inline-block;background:#16A34A;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700;">Postpone This Shipment</a></p>
       <p>If you take no action, the order ships automatically on schedule using your saved payment method.</p>`
    ),
    tags: ["pre-shipment-reminder"],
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
    html: wrapEmailHtml("Dispatch alert", `<pre style="white-space:pre-wrap;font-family:inherit;">${text}</pre>`),
    tags: ["invoice-paid"],
  });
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
    switch (event.type) {
      case "checkout.session.completed":
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;
      case "invoice.upcoming":
        await handleInvoiceUpcoming(event.data.object as Stripe.Invoice);
        break;
      case "invoice.paid":
        await handleInvoicePaid(event.data.object as Stripe.Invoice);
        break;
      default:
        break;
    }
  } catch (error) {
    console.error("stripe webhook handler failed", error);
    return NextResponse.json({ ok: false, error: "Webhook handler failed." }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
