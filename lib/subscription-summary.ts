import type Stripe from "stripe";
import { cadenceLabel } from "@/lib/auto-delivery";
import { formatUsdFromCents } from "@/lib/pricing";
import { getStripe } from "@/lib/stripe";

export type SubscriptionSummary = {
  subscriptionId: string;
  customerEmail: string | null;
  status: string;
  sku: string | null;
  quantity: string | null;
  bundleTier: string | null;
  cadence: string | null;
  itemsJson: string | null;
  nextChargeAt: string | null;
  nextChargeUnix: number | null;
  amountLabel: string | null;
};

function unixToIso(unix: number | null | undefined): string | null {
  if (!unix) return null;
  return new Date(unix * 1000).toISOString();
}

export function nextChargeUnix(subscription: Stripe.Subscription): number | null {
  if (subscription.trial_end && subscription.trial_end * 1000 > Date.now()) {
    return subscription.trial_end;
  }
  const itemEnd = subscription.items.data[0]?.current_period_end;
  return itemEnd ?? null;
}

export async function loadSubscriptionSummary(subscriptionId: string): Promise<SubscriptionSummary | null> {
  const stripe = getStripe();
  if (!stripe) return null;
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["customer", "latest_invoice"],
  });
  const customer = subscription.customer;
  const customerEmail =
    typeof customer === "object" && customer && "email" in customer ? customer.email ?? null : null;
  const nextUnix = nextChargeUnix(subscription);
  const latestInvoice = subscription.latest_invoice;
  const amount =
    typeof latestInvoice === "object" && latestInvoice && "amount_due" in latestInvoice
      ? latestInvoice.amount_due
      : subscription.items.data.reduce((sum, item) => {
          const unit = item.price.unit_amount ?? 0;
          return sum + unit * (item.quantity ?? 0);
        }, 0);

  return {
    subscriptionId: subscription.id,
    customerEmail,
    status: subscription.status,
    sku: subscription.metadata?.sku || null,
    quantity: subscription.metadata?.quantity || null,
    bundleTier: subscription.metadata?.bundle_tier || null,
    cadence: cadenceLabel(subscription.metadata?.cadence, Number(subscription.metadata?.custom_weeks) || null),
    itemsJson: subscription.metadata?.items || null,
    nextChargeAt: unixToIso(nextUnix),
    nextChargeUnix: nextUnix,
    amountLabel: amount != null ? formatUsdFromCents(amount) : null,
  };
}

export async function postponeSubscription(
  subscriptionId: string,
  weeks: 1 | 2 | 4
): Promise<{ ok: true; summary: SubscriptionSummary } | { ok: false; error: string }> {
  const stripe = getStripe();
  if (!stripe) return { ok: false, error: "Stripe is not configured." };

  const subscription = await stripe.subscriptions.retrieve(subscriptionId);
  if (subscription.status === "canceled") {
    return { ok: false, error: "This subscription is canceled." };
  }

  const currentNext = nextChargeUnix(subscription);
  if (!currentNext) {
    return { ok: false, error: "Unable to determine the next shipment date." };
  }

  const nextUnix = currentNext + weeks * 7 * 24 * 60 * 60;
  // Delay the next invoice/shipment without creating a prorated invoice.
  // trial_end moves the billing cycle anchor; proration_behavior none skips credits/charges.
  await stripe.subscriptions.update(subscriptionId, {
    trial_end: nextUnix,
    proration_behavior: "none",
  });

  const summary = await loadSubscriptionSummary(subscriptionId);
  if (!summary) return { ok: false, error: "Postpone succeeded but the updated schedule could not be loaded." };
  return { ok: true, summary };
}
