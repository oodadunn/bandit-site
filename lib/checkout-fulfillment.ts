/**
 * Paid-order fulfillment for Stripe Checkout, including delayed ACH clearance.
 *
 * Card payments arrive as checkout.session.completed with payment_status=paid.
 * ACH (us_bank_account) completes Checkout immediately with payment_status=unpaid,
 * then later fires async_payment_succeeded or async_payment_failed.
 */
import type Stripe from "stripe";
import { syncOrderToAttio } from "@/lib/attio";
import {
  claimCheckoutFulfillmentStep,
  completeCheckoutFulfillmentStep,
  failCheckoutFulfillmentStep,
  type CheckoutFulfillmentStep,
} from "@/lib/checkout-fulfillment-store";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { buildCustomerOrderEmail, buildInternalOrderEmail, orderEmailContextFromMetadata } from "@/lib/order-emails";
import { notifyAdminOfDraftPurchaseOrder } from "@/lib/po-notify";
import { formatUsdFromCents } from "@/lib/pricing";
import { createPurchaseOrderFromCheckoutSession } from "@/lib/purchase-orders";
import { getStripe } from "@/lib/stripe";
import { taxExemptionFromMetadata } from "@/lib/tax-exemption";

export type CheckoutWebhookEventType =
  | "checkout.session.completed"
  | "checkout.session.async_payment_succeeded"
  | "checkout.session.async_payment_failed";

export type CheckoutFulfillmentResult = {
  action: "fulfilled" | "pending" | "failed_notified" | "ignored";
  sessionId: string;
  paymentStatus: string | null;
};

export type CheckoutFulfillmentDeps = {
  sendEmail: typeof sendEmail;
  syncOrderToAttio: typeof syncOrderToAttio;
  createPurchaseOrderFromCheckoutSession: typeof createPurchaseOrderFromCheckoutSession;
  notifyAdminOfDraftPurchaseOrder: typeof notifyAdminOfDraftPurchaseOrder;
  retrieveSession?: (sessionId: string) => Promise<Stripe.Checkout.Session | null>;
};

const defaultDeps: CheckoutFulfillmentDeps = {
  sendEmail,
  syncOrderToAttio,
  createPurchaseOrderFromCheckoutSession,
  notifyAdminOfDraftPurchaseOrder,
};

export function checkoutSessionPaymentReady(session: {
  payment_status?: string | null;
}): boolean {
  return session.payment_status === "paid" || session.payment_status === "no_payment_required";
}

function companyFromSession(session: Stripe.Checkout.Session): string | null {
  const field = session.custom_fields?.find((f) => f.key === "company_name");
  return field?.text?.value?.trim() || session.metadata?.company_name?.trim() || null;
}

function shippingSummary(session: Stripe.Checkout.Session): string {
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  if (!address) return "Shipping address collected in Stripe Checkout.";
  return [shipping?.name, address.line1, address.line2, address.city, address.state, address.postal_code, address.country]
    .filter(Boolean)
    .join(", ");
}

function parseMetadataItems(session: Stripe.Checkout.Session): {
  itemsLabel: string;
  skus: string;
  quantity: string;
  bundleTier: string;
} {
  const fallbackItems = session.metadata?.items || `${session.metadata?.sku ?? ""} × ${session.metadata?.quantity ?? ""}`;
  try {
    const parsed = JSON.parse(session.metadata?.items || "[]") as Array<{
      sku?: string;
      quantity?: number;
      tier?: string;
    }>;
    if (Array.isArray(parsed) && parsed.length) {
      return {
        itemsLabel: parsed.map((item) => `${item.sku ?? ""} × ${item.quantity ?? ""}`).join(", "),
        skus: parsed.map((item) => item.sku).filter(Boolean).join(", "),
        quantity: parsed.map((item) => String(item.quantity ?? "")).filter(Boolean).join(", "),
        bundleTier: parsed
          .map((item) => (item.tier === "full_pallet" ? "full-pallet" : item.tier === "under_pallet" ? "under-pallet" : item.tier))
          .filter(Boolean)
          .join(", "),
      };
    }
  } catch {
    // Keep the compact metadata string when JSON parsing fails.
  }
  return {
    itemsLabel: fallbackItems,
    skus: session.metadata?.sku || fallbackItems,
    quantity: session.metadata?.quantity || "",
    bundleTier:
      session.metadata?.bundle_tier === "full_pallet"
        ? "full-pallet"
        : session.metadata?.bundle_tier === "under_pallet"
          ? "under-pallet"
          : session.metadata?.bundle_tier || "",
  };
}

async function hydrateSession(
  session: Stripe.Checkout.Session,
  deps: CheckoutFulfillmentDeps
): Promise<Stripe.Checkout.Session> {
  if (deps.retrieveSession) {
    const retrieved = await deps.retrieveSession(session.id);
    return retrieved ?? session;
  }
  const stripe = getStripe();
  if (!stripe) return session;
  try {
    return await stripe.checkout.sessions.retrieve(session.id);
  } catch (error) {
    console.error("Unable to refresh checkout session for fulfillment", error);
    return session;
  }
}

async function runFulfillmentStep(
  session: Stripe.Checkout.Session,
  eventType: string,
  step: CheckoutFulfillmentStep,
  work: () => Promise<void>
): Promise<void> {
  const claimed = await claimCheckoutFulfillmentStep({
    sessionId: session.id,
    step,
    paymentStatus: session.payment_status,
    eventType,
  });
  if (!claimed) return;
  try {
    await work();
    await completeCheckoutFulfillmentStep(session.id, step);
  } catch (error) {
    await failCheckoutFulfillmentStep(session.id, step);
    throw error;
  }
}

function sessionEmailContext(session: Stripe.Checkout.Session) {
  const email = session.customer_details?.email || session.customer_email || "";
  const mode = session.mode === "subscription" ? "Recurring auto-delivery" : "One-time order";
  const total = session.amount_total != null ? formatUsdFromCents(session.amount_total) : "See Stripe";
  const parsedItems = parseMetadataItems(session);
  const company = companyFromSession(session);
  const shipTo = shippingSummary(session);
  const phone = session.customer_details?.phone || "";
  const shipping = session.collected_information?.shipping_details?.address;
  const subscriptionId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id || "";
  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id || "";
  const taxExemption = taxExemptionFromMetadata(session.metadata);
  const emailContext = orderEmailContextFromMetadata({
    modeLabel: mode,
    total,
    items: parsedItems.itemsLabel,
    sessionId: session.id,
    metadata: session.metadata,
    paymentStatus: session.payment_status,
    customerName: session.customer_details?.name || "",
    customerEmail: email,
    company,
    phone,
    shipTo,
    cadence: session.metadata?.cadence_label || session.metadata?.cadence || "one_time",
    stripeCustomerId: customerId,
    stripeSubscriptionId: subscriptionId,
  });
  return {
    email,
    mode,
    parsedItems,
    company,
    phone,
    shipping,
    subscriptionId,
    taxExemption,
    emailContext,
  };
}

export async function fulfillPaidCheckoutSession(
  session: Stripe.Checkout.Session,
  eventType: string,
  deps: CheckoutFulfillmentDeps = defaultDeps
): Promise<void> {
  const context = sessionEmailContext(session);

  await runFulfillmentStep(session, eventType, "customer_confirmation_email", async () => {
    if (!context.email) return;
    const customerEmail = buildCustomerOrderEmail(context.emailContext);
    const result = await deps.sendEmail({
      to: context.email,
      subject: `Bandit Wire order confirmation (${session.id})`,
      text: customerEmail.text,
      html: wrapEmailHtml("Order confirmation", customerEmail.htmlBody, {
        items: context.parsedItems.itemsLabel
          ? context.parsedItems.itemsLabel.split(/[,\n]/).map((part) => ({ name: part.trim() }))
          : [{ sku: session.metadata?.sku, name: context.emailContext.items }],
        cards: customerEmail.cards,
      }),
      tags: ["order-confirmation"],
      from: "Bandit Wire Orders <orders@banditwire.com>",
      replyTo: "jason@banditwire.com",
    });
    if (!result.ok) {
      throw new Error(result.error || "Customer confirmation email failed.");
    }
  });

  await runFulfillmentStep(session, eventType, "fulfillment_notification_email", async () => {
    const internalEmail = buildInternalOrderEmail(context.emailContext);
    const result = await deps.sendEmail({
      to: orderNotifyEmail(),
      subject: `Bandit Wire fulfillment: ${context.mode} ${session.id}`,
      text: internalEmail.text,
      html: wrapEmailHtml("Fulfillment notification", `<p>Dispatch this Bandit Wire order.</p>`, {
        items: [{ sku: session.metadata?.sku, name: context.emailContext.items }],
        cards: [
          {
            title: "Fulfillment",
            rows: [
              { label: "Checkout session", value: context.emailContext.sessionId },
              { label: "Payment status", value: context.emailContext.paymentStatus },
              { label: "Customer", value: `${context.emailContext.customerName || ""} <${context.emailContext.customerEmail || ""}>` },
              { label: "Company", value: context.company },
              { label: "Phone", value: context.phone },
              { label: "Ship to", value: context.emailContext.shipTo },
              { label: "Items", value: context.emailContext.items },
              { label: "Cadence", value: context.emailContext.cadence || "one_time" },
              { label: "Wire total", value: context.emailContext.total },
            ],
          },
        ],
      }),
      tags: ["fulfillment"],
    });
    if (!result.ok) {
      throw new Error(result.error || "Fulfillment notification email failed.");
    }
  });

  await runFulfillmentStep(session, eventType, "attio_order_sync", async () => {
    try {
      await deps.syncOrderToAttio({
        email: context.email,
        name: session.customer_details?.name || "",
        phone: context.phone,
        companyName: context.company,
        note: {
          orderType: session.mode === "subscription" ? "recurring" : "one-time",
          cadence: session.metadata?.cadence_label || session.metadata?.cadence || "one-time",
          items: context.parsedItems.itemsLabel,
          skus: context.parsedItems.skus,
          quantity: context.parsedItems.quantity,
          bundleTier: context.parsedItems.bundleTier,
          totalAmount: context.emailContext.total,
          shippingCity: context.shipping?.city || null,
          shippingState: context.shipping?.state || null,
          checkoutSessionId: session.id,
          subscriptionId: context.subscriptionId || null,
          taxExemption: context.taxExemption,
          customerName: session.customer_details?.name || "",
          customerEmail: context.email,
          companyName: context.company,
        },
      });
    } catch (error) {
      console.error("Attio checkout sync failed", error);
    }
  });

  await runFulfillmentStep(session, eventType, "purchase_order_draft", async () => {
    const po = await deps.createPurchaseOrderFromCheckoutSession(session);
    if (po?.created) {
      await deps.notifyAdminOfDraftPurchaseOrder(po.order);
    }
  });
}

async function recordPendingCheckoutPayment(
  session: Stripe.Checkout.Session,
  eventType: string
): Promise<void> {
  await runFulfillmentStep(session, eventType, "pending_payment_recorded", async () => {
    console.info(
      JSON.stringify({
        type: "checkout_payment_pending",
        sessionId: session.id,
        paymentStatus: session.payment_status,
        mode: session.mode,
        eventType,
      })
    );
  });
}

async function notifyAsyncPaymentFailed(
  session: Stripe.Checkout.Session,
  eventType: string,
  deps: CheckoutFulfillmentDeps
): Promise<void> {
  const context = sessionEmailContext(session);
  await runFulfillmentStep(session, eventType, "async_payment_failed_notice", async () => {
    const text = [
      "ACH payment failed — do not ship this Bandit Wire order.",
      `Checkout session: ${session.id}`,
      `Payment status: ${session.payment_status || "unpaid"}`,
      `Customer: ${session.customer_details?.name || ""} <${context.email}>`,
      context.company ? `Company: ${context.company}` : null,
      context.phone ? `Phone: ${context.phone}` : null,
      `Ship to: ${shippingSummary(session)}`,
      `Items: ${context.parsedItems.itemsLabel}`,
      `Wire total: ${context.emailContext.total}`,
      "No vendor purchase order was created.",
    ]
      .filter(Boolean)
      .join("\n");

    const result = await deps.sendEmail({
      to: orderNotifyEmail(),
      subject: `Bandit Wire ACH payment failed: ${session.id}`,
      text,
      html: wrapEmailHtml("ACH payment failed", `<p>Do not ship this Bandit Wire order. No vendor purchase order was created.</p>`, {
        items: [{ sku: session.metadata?.sku, name: context.parsedItems.itemsLabel }],
        cards: [
          {
            title: "Failed ACH payment",
            rows: [
              { label: "Checkout session", value: session.id },
              { label: "Payment status", value: session.payment_status || "unpaid" },
              { label: "Customer", value: `${session.customer_details?.name || ""} <${context.email}>` },
              { label: "Company", value: context.company },
              { label: "Ship to", value: shippingSummary(session) },
              { label: "Items", value: context.parsedItems.itemsLabel },
              { label: "Wire total", value: context.emailContext.total },
            ],
          },
        ],
      }),
      tags: ["ach-payment-failed"],
    });
    if (!result.ok) {
      throw new Error(result.error || "ACH payment failure notice failed.");
    }
  });
}

export async function handleCheckoutWebhookSession(
  eventType: CheckoutWebhookEventType,
  session: Stripe.Checkout.Session,
  deps: CheckoutFulfillmentDeps = defaultDeps
): Promise<CheckoutFulfillmentResult> {
  const hydrated = await hydrateSession(session, deps);
  const paymentStatus = hydrated.payment_status ?? null;

  if (eventType === "checkout.session.async_payment_failed") {
    await notifyAsyncPaymentFailed(hydrated, eventType, deps);
    return { action: "failed_notified", sessionId: hydrated.id, paymentStatus };
  }

  if (!checkoutSessionPaymentReady(hydrated)) {
    if (eventType === "checkout.session.completed") {
      await recordPendingCheckoutPayment(hydrated, eventType);
      return { action: "pending", sessionId: hydrated.id, paymentStatus };
    }
    console.info(
      JSON.stringify({
        type: "checkout_async_payment_not_ready",
        sessionId: hydrated.id,
        paymentStatus,
        eventType,
      })
    );
    return { action: "ignored", sessionId: hydrated.id, paymentStatus };
  }

  await fulfillPaidCheckoutSession(hydrated, eventType, deps);
  return { action: "fulfilled", sessionId: hydrated.id, paymentStatus };
}
