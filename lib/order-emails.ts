import {
  customerTaxExemptionCallout,
  internalTaxExemptionLines,
  taxExemptionFromMetadata,
  type TaxExemptionDetails,
} from "./tax-exemption";

export type OrderEmailContext = {
  modeLabel: string;
  total: string;
  items: string;
  sessionId: string;
  paymentStatus?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  company?: string | null;
  phone?: string | null;
  shipTo?: string | null;
  cadence?: string | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
  taxExemption: TaxExemptionDetails;
};

export function orderEmailContextFromMetadata(input: {
  modeLabel: string;
  total: string;
  items: string;
  sessionId: string;
  metadata?: Record<string, string> | null;
  paymentStatus?: string | null;
  customerName?: string | null;
  customerEmail?: string | null;
  company?: string | null;
  phone?: string | null;
  shipTo?: string | null;
  cadence?: string | null;
  stripeCustomerId?: string | null;
  stripeSubscriptionId?: string | null;
}): OrderEmailContext {
  const taxExemption = taxExemptionFromMetadata(input.metadata);
  return {
    ...input,
    company: input.company || taxExemption.companyName || null,
    taxExemption,
  };
}

export function buildCustomerOrderEmail(context: OrderEmailContext): {
  text: string;
  htmlBody: string;
  cards: Array<{ title: string; rows: Array<{ label: string; value: string | null | undefined }> }>;
} {
  const callout = customerTaxExemptionCallout(context.taxExemption);
  const lines = [
    `Thanks for your ${context.modeLabel.toLowerCase()} with Bandit Wire.`,
    `Order total (wire only, before freight): ${context.total}`,
    `Items: ${context.items}`,
    context.modeLabel.toLowerCase().includes("recurring")
      ? "You will receive an email 7 days before every future shipment with a 1-click postpone option. If you take no action, the order ships automatically using your saved payment method."
      : "LTL freight is confirmed prior to dispatch or billed on a custom freight quote.",
    callout,
  ].filter(Boolean);

  const htmlCallout = callout
    ? `<div style="margin-top:16px;padding:12px 14px;border-radius:8px;background:#F0FDF4;border:1px solid #86EFAC;color:#14532D;"><strong>Tax-exempt purchase</strong><p style="margin:8px 0 0;">${callout}</p></div>`
    : "";

  return {
    text: lines.join("\n"),
    htmlBody: `<p>${lines.filter((line) => line !== callout).join("<br/>")}</p>${htmlCallout}`,
    cards: [
      {
        title: "Order",
        rows: [
          { label: "Type", value: context.modeLabel },
          { label: "Total", value: context.total },
          { label: "Items", value: context.items },
          { label: "Company", value: context.company },
          { label: "Ship to", value: context.shipTo },
        ],
      },
    ],
  };
}

export function buildInternalOrderEmail(context: OrderEmailContext): { text: string } {
  const text = [
    `New ${context.modeLabel}`,
    `Checkout session: ${context.sessionId}`,
    context.paymentStatus ? `Payment status: ${context.paymentStatus}` : null,
    `Customer: ${context.customerName || ""} <${context.customerEmail || ""}>`,
    context.company ? `Company: ${context.company}` : null,
    context.phone ? `Phone: ${context.phone}` : null,
    context.shipTo ? `Ship to: ${context.shipTo}` : null,
    `Items: ${context.items}`,
    `Cadence: ${context.cadence || "one_time"}`,
    `Wire total: ${context.total}`,
    context.stripeCustomerId ? `Stripe customer: ${context.stripeCustomerId}` : null,
    context.stripeSubscriptionId ? `Stripe subscription: ${context.stripeSubscriptionId}` : null,
    ...internalTaxExemptionLines(context.taxExemption),
  ]
    .filter(Boolean)
    .join("\n");
  return { text };
}

export function buildQuoteNotificationEmail(input: {
  title: string;
  lines: Array<string | null | undefined>;
  taxExemption: TaxExemptionDetails;
}): { text: string } {
  const text = [input.title, ...input.lines, ...internalTaxExemptionLines(input.taxExemption)]
    .filter(Boolean)
    .join("\n");
  return { text };
}
