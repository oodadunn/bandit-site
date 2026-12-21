/**
 * Customer and vendor Order-to-Cash emails.
 * Customer copy never includes vendor names, wholesale cost, or margin.
 */
import {
  BANDIT_JASON_FROM,
  BANDIT_ORDERS_FROM,
  BANDIT_REPLY_TO,
  emailSummaryCard,
  escapeHtml,
  productImageForWireItems,
  wrapEmailHtml,
} from "@/lib/email";
import { formatUsdFromCents } from "@/lib/pricing";
import { getSiteBaseUrl } from "@/lib/stripe";
import {
  DEFAULT_VENDOR_EMAIL,
  customerFacingTextLeaks,
  type WireOpsOrder,
} from "@/lib/order-to-cash";

function shipTo(order: WireOpsOrder): string {
  return [order.delivery_address, order.delivery_city, order.delivery_state, order.delivery_zip]
    .filter(Boolean)
    .join(", ");
}

function itemLines(order: WireOpsOrder): string {
  return order.items
    .map((item) => {
      const spec = [item.gauge ? `${item.gauge} ga` : null, item.length_ft ? `${item.length_ft} ft` : null]
        .filter(Boolean)
        .join(" · ");
      return `${item.quantity} × ${item.product_name}${spec ? ` (${spec})` : ""}${item.package_label ? ` — ${item.package_label}` : ""}`;
    })
    .join("\n");
}

function receivingLabel(order: WireOpsOrder): string {
  if (order.receiving_access === "liftgate") return "Liftgate needed";
  if (order.receiving_access === "commercial_dock") return "Commercial dock";
  return "Receiving access not specified";
}

function assertCustomerSafe(text: string, html: string): void {
  if (customerFacingTextLeaks(text) || customerFacingTextLeaks(html)) {
    throw new Error("Customer email failed the privacy check.");
  }
}

export function buildVendorFreightRequestDraft(order: WireOpsOrder): { subject: string; text: string; html: string } {
  const destination = [order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", ");
  const subject = `Bandit Wire freight quote request · ${order.company || order.customer_name || "customer"} · ${order.delivery_zip || ""}`.trim();
  const text = [
    "Hello Amanda,",
    "",
    "Please quote delivered pricing and lead time for the Bandit Wire LLC order below.",
    "",
    `Destination: ${destination || "See notes"}`,
    `Receiving: ${receivingLabel(order)}`,
    order.customer_notes ? `Receiving notes: ${order.customer_notes}` : null,
    "",
    "Items:",
    itemLines(order) || "See attached request.",
    "",
    "Please reply with:",
    "- Delivered price (wire + freight, or a single delivered total)",
    "- Lead time / estimated ship window",
    "",
    "Thank you,",
    "Jason Dunn",
    "Bandit Wire LLC",
    "jason@banditwire.com",
  ]
    .filter((line) => line != null)
    .join("\n");

  const html = wrapEmailHtml(
    "Freight quote request",
    `<p>Hello Amanda,</p>
     <p>Please quote delivered pricing and lead time for the Bandit Wire LLC order below.</p>
     <p>Please reply with the delivered price (wire + freight, or a single delivered total) and lead time.</p>
     <p>Thank you,<br/>Jason Dunn<br/>Bandit Wire LLC<br/>jason@banditwire.com</p>`,
    {
      items: order.items,
      cards: [
        {
          title: "Ship-to",
          rows: [
            { label: "Destination", value: destination },
            { label: "Receiving", value: receivingLabel(order) },
            { label: "Notes", value: order.customer_notes },
          ],
        },
        {
          title: "Wire",
          rows: order.items.map((item) => ({
            label: item.product_id,
            value: `${item.quantity} × ${item.product_name}${item.package_label ? ` · ${item.package_label}` : ""}`,
          })),
        },
      ],
    }
  );

  return { subject, text, html };
}

export function vendorFreightRecipient(orderVendorEmail?: string | null): string {
  return orderVendorEmail?.trim() || DEFAULT_VENDOR_EMAIL;
}

export function salesOrderUrl(token: string): string {
  return `${getSiteBaseUrl()}/orders/so/${encodeURIComponent(token)}`;
}

export function buildCustomerDeliveredQuoteEmail(order: WireOpsOrder): {
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
} {
  if (!order.sales_order_token || !order.sales_order_number || order.customer_delivered_total_cents == null) {
    throw new Error("Sales Order identity and delivered total are required before emailing the customer.");
  }
  const url = salesOrderUrl(order.sales_order_token);
  const total = formatUsdFromCents(order.customer_delivered_total_cents);
  const subject = `Bandit Wire delivered quote ${order.sales_order_number}`;
  const text = [
    `Hi ${order.customer_name || order.company || "there"},`,
    "",
    "Your freight-included Bandit Wire quote is ready. Review the Sales Order, then sign to authorize the order.",
    "",
    `Sales Order: ${order.sales_order_number}`,
    `Company: ${order.company || ""}`,
    `Ship to: ${shipTo(order)}`,
    `Receiving: ${receivingLabel(order)}`,
    `Items:\n${itemLines(order)}`,
    `Delivered total: ${total}`,
    `Terms: ${order.payment_terms}`,
    "",
    `Review and sign: ${url}`,
    "",
    "Questions? Reply to this email or write jason@banditwire.com.",
    "",
    "Bandit Wire LLC",
    "Nationwide delivery",
  ].join("\n");

  const html = wrapEmailHtml(
    `Delivered quote ${order.sales_order_number}`,
    `<p>Hi ${escapeHtml(order.customer_name || order.company || "there")},</p>
     <p>Your freight-included quote is ready. Review the Sales Order and sign to authorize the order. After you sign, you can pay by card or ACH.</p>
     <p>Questions? Reply to this email or write <a href="mailto:jason@banditwire.com">jason@banditwire.com</a>.</p>`,
    {
      items: order.items,
      cards: [
        {
          title: "Sales Order",
          rows: [
            { label: "Number", value: order.sales_order_number },
            { label: "Company", value: order.company },
            { label: "Ship to", value: shipTo(order) },
            { label: "Receiving", value: receivingLabel(order) },
            { label: "Delivered total", value: total },
            { label: "Terms", value: order.payment_terms },
          ],
        },
        {
          title: "Wire",
          rows: order.items.map((item) => ({
            label: `${item.quantity} ${item.quantity === 1 ? "unit" : "units"}`,
            value: `${item.product_name}${item.package_label ? ` · ${item.package_label}` : ""}`,
          })),
        },
      ],
      cta: { href: url, label: "Review and sign Sales Order" },
    }
  );

  assertCustomerSafe(text, html);
  return { subject, text, html, from: BANDIT_ORDERS_FROM, replyTo: BANDIT_REPLY_TO };
}

export function buildShippedUpdateEmail(order: WireOpsOrder): {
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
} {
  const subject = `Bandit Wire shipment update${order.sales_order_number ? ` · ${order.sales_order_number}` : ""}`;
  const text = [
    `Hi ${order.customer_name || order.company || "there"},`,
    "",
    "Your Bandit Wire order is on the way.",
    order.sales_order_number ? `Sales Order: ${order.sales_order_number}` : null,
    order.carrier_name ? `Carrier: ${order.carrier_name}` : null,
    order.pro_bol_number ? `PRO / BOL: ${order.pro_bol_number}` : null,
    order.estimated_delivery_date ? `Estimated delivery: ${order.estimated_delivery_date}` : null,
    `Ship to: ${shipTo(order)}`,
    "",
    "Questions? Reply to this email or write jason@banditwire.com.",
    "",
    "Bandit Wire LLC",
    "Nationwide delivery",
  ]
    .filter(Boolean)
    .join("\n");

  const html = wrapEmailHtml(
    "Your order is on the way",
    `<p>Hi ${escapeHtml(order.customer_name || order.company || "there")},</p>
     <p>Your Bandit Wire order has shipped. Tracking details are below.</p>`,
    {
      items: order.items,
      cards: [
        {
          title: "Shipment",
          rows: [
            { label: "Sales Order", value: order.sales_order_number },
            { label: "Carrier", value: order.carrier_name },
            { label: "PRO / BOL", value: order.pro_bol_number },
            { label: "Pickup", value: order.pickup_date },
            { label: "ETA", value: order.estimated_delivery_date },
            { label: "Ship to", value: shipTo(order) },
          ],
        },
      ],
    }
  );
  assertCustomerSafe(text, html);
  return { subject, text, html, from: BANDIT_ORDERS_FROM, replyTo: BANDIT_REPLY_TO };
}

export function buildDeliveredConfirmationEmail(order: WireOpsOrder): {
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
} {
  const subject = `Bandit Wire delivery confirmation${order.sales_order_number ? ` · ${order.sales_order_number}` : ""}`;
  const delivered = order.delivered_at ? order.delivered_at.slice(0, 10) : new Date().toISOString().slice(0, 10);
  const text = [
    `Hi ${order.customer_name || order.company || "there"},`,
    "",
    "Your Bandit Wire order has been delivered.",
    order.sales_order_number ? `Sales Order: ${order.sales_order_number}` : null,
    `Delivered: ${delivered}`,
    order.carrier_name ? `Carrier: ${order.carrier_name}` : null,
    order.pro_bol_number ? `PRO / BOL: ${order.pro_bol_number}` : null,
    `Ship to: ${shipTo(order)}`,
    "",
    "Thank you for choosing Bandit Wire. Reply to this email if anything needs attention.",
    "",
    "Bandit Wire LLC",
    "Nationwide delivery",
  ]
    .filter(Boolean)
    .join("\n");

  const html = wrapEmailHtml(
    "Delivery confirmation",
    `<p>Hi ${escapeHtml(order.customer_name || order.company || "there")},</p>
     <p>Your Bandit Wire order has been delivered. Thank you for choosing Bandit Wire.</p>`,
    {
      items: order.items,
      cards: [
        {
          title: "Delivery",
          rows: [
            { label: "Sales Order", value: order.sales_order_number },
            { label: "Delivered", value: delivered },
            { label: "Carrier", value: order.carrier_name },
            { label: "PRO / BOL", value: order.pro_bol_number },
            { label: "Ship to", value: shipTo(order) },
          ],
        },
      ],
    }
  );
  assertCustomerSafe(text, html);
  return { subject, text, html, from: BANDIT_ORDERS_FROM, replyTo: BANDIT_REPLY_TO };
}

export function vendorFreightSendPayload(order: WireOpsOrder, override?: { subject?: string; text?: string }) {
  const draft = buildVendorFreightRequestDraft(order);
  return {
    to: vendorFreightRecipient(),
    from: BANDIT_JASON_FROM,
    replyTo: BANDIT_REPLY_TO,
    subject: override?.subject?.trim() || order.vendor_freight_email_subject || draft.subject,
    text: override?.text?.trim() || order.vendor_freight_email_body || draft.text,
    html: wrapEmailHtml("Freight quote request", `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(override?.text?.trim() || order.vendor_freight_email_body || draft.text)}</pre>`, {
      items: order.items,
    }),
    tags: ["vendor-freight-request"],
  };
}

export { emailSummaryCard, productImageForWireItems };
