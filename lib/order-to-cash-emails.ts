/**
 * Customer and vendor Order-to-Cash emails.
 * Customer copy never includes vendor names, wholesale cost, or margin.
 */
import {
  BANDIT_JASON_FROM,
  BANDIT_ORDERS_FROM,
  BANDIT_REPLY_TO,
  EMAIL_IMAGE_BOUQUET,
  EMAIL_IMAGE_FULL_PALLET,
  EMAIL_IMAGE_SINGLE_LOOP,
  emailSummaryCard,
  escapeHtml,
  orderFromEmail,
  orderNotifyEmail,
  productImageForWireItems,
  sendEmail,
  wrapEmailHtml,
  type EmailPayload,
  type EmailResult,
} from "@/lib/email";
import { formatUsdFromCents } from "@/lib/pricing";
import { getSiteBaseUrl } from "@/lib/stripe";
import {
  DEFAULT_VENDOR_EMAIL,
  customerFacingTextLeaks,
  type WireOpsOrder,
} from "@/lib/order-to-cash";
import { vendorFacingSkuLabel } from "@/lib/bandit-sku";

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
  const base =
    order.receiving_access === "liftgate"
      ? "Liftgate needed"
      : order.receiving_access === "commercial_dock"
        ? "Commercial dock"
        : "Receiving access not specified";
  const extras = [
    order.residential_delivery ? "residential delivery" : null,
    order.limited_access ? "limited access" : null,
    order.delivery_appointment ? "delivery appointment" : null,
    order.inside_delivery ? "inside delivery" : null,
  ].filter(Boolean);
  return extras.length ? `${base}; ${extras.join(", ")}` : base;
}

export function vendorGreeting(contactName?: string | null): string {
  const first = contactName?.trim().split(/\s+/).filter(Boolean)[0];
  return first ? `Hello ${first},` : "Hello team,";
}

export function distinctVendorDeliveryNotes(order: WireOpsOrder): string | null {
  const raw = order.customer_notes?.trim();
  if (!raw) return null;
  const receiving = receivingLabel(order).toLowerCase();
  const lines = raw
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => {
      const lower = line.toLowerCase();
      if (lower === receiving) return false;
      if (lower === `receiving: ${receiving}`) return false;
      if (/^receiving(\s+notes)?:\s*/i.test(line)) {
        const value = line.replace(/^receiving(\s+notes)?:\s*/i, "").trim().toLowerCase();
        if (!value || value === receiving) return false;
      }
      return true;
    });
  return lines.length ? lines.join("\n") : null;
}

export type VendorFreightContact = {
  contact_name?: string | null;
  name?: string | null;
  email?: string | null;
};

function assertCustomerSafe(text: string, html: string): void {
  if (customerFacingTextLeaks(text) || customerFacingTextLeaks(html)) {
    throw new Error("Customer email failed the privacy check.");
  }
}

export const VENDOR_FREIGHT_QUOTE_CTA = "Submit Freight Quote Online →";

export function vendorFreightQuoteLinkBlock(quoteUrl: string): string {
  return [
    VENDOR_FREIGHT_QUOTE_CTA,
    `Submit your freight quote online in about 10 seconds: ${quoteUrl}`,
    "You can still reply to this email if you prefer.",
  ].join("\n");
}

export function withVendorFreightQuoteLink(text: string, quoteUrl?: string | null): string {
  const trimmed = text.trim();
  if (!quoteUrl) return trimmed;
  if (trimmed.includes(quoteUrl)) return trimmed;
  return `${trimmed}\n\n${vendorFreightQuoteLinkBlock(quoteUrl)}`;
}

function vendorFreightQuoteCtaHtml(quoteUrl: string): string {
  return `<p style="margin:20px 0 8px;"><a href="${escapeHtml(quoteUrl)}" style="display:inline-block;background:#39FF14;color:#0A0A0A;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700;">${escapeHtml(VENDOR_FREIGHT_QUOTE_CTA)}</a></p>
     <p style="margin:0 0 12px;color:#4B5563;font-size:13px;">You can still reply to this email if you prefer.</p>`;
}

export function buildVendorFreightRequestDraft(
  order: WireOpsOrder,
  vendor?: VendorFreightContact | null,
  quoteUrl?: string | null
): { subject: string; text: string; html: string } {
  const destination = [order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", ");
  const greeting = vendorGreeting(vendor?.contact_name);
  const notes = distinctVendorDeliveryNotes(order);
  const liftgate = order.receiving_access === "liftgate" ? " (including liftgate)" : "";
  const subject = `Bandit Wire freight quote request · ${order.company || order.customer_name || "customer"} · ${order.delivery_zip || ""}`.trim();
  const text = [
    greeting,
    "",
    "Please quote LTL freight cost and lead time for the Bandit Wire LLC order below. Wire pricing is already on file.",
    "",
    `Destination: ${destination || "See notes"}`,
    order.delivery_zip ? `Destination ZIP: ${order.delivery_zip}` : null,
    `Receiving: ${receivingLabel(order)}`,
    notes ? `Delivery notes: ${notes}` : null,
    "",
    "Items:",
    itemLines(order) || "See attached request.",
    "",
    quoteUrl ? vendorFreightQuoteLinkBlock(quoteUrl) : null,
    quoteUrl ? "" : null,
    "Please reply with:",
    `- LTL freight cost to the destination ZIP${liftgate ? " (including liftgate if needed)" : ""}`,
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
    `<p>${escapeHtml(greeting)}</p>
     <p>Please quote LTL freight cost and lead time for the Bandit Wire LLC order below. Wire pricing is already on file.</p>
     ${quoteUrl ? vendorFreightQuoteCtaHtml(quoteUrl) : ""}
     <p>Please reply with:</p>
     <ul>
       <li>LTL freight cost to the destination ZIP${order.receiving_access === "liftgate" ? " (including liftgate if needed)" : ""}</li>
       <li>Lead time / estimated ship window</li>
     </ul>
     <p>Thank you,<br/>Jason Dunn<br/>Bandit Wire LLC<br/>jason@banditwire.com</p>`,
    {
      productImage: EMAIL_IMAGE_FULL_PALLET,
      items: order.items,
      cards: [
        {
          title: "Ship-to",
          rows: [
            { label: "Destination", value: destination },
            { label: "ZIP", value: order.delivery_zip },
            { label: "Receiving", value: receivingLabel(order) },
            { label: "Delivery notes", value: notes },
          ],
        },
        {
          title: "Wire",
          rows: order.items.map((item) => ({
            label: vendorFacingSkuLabel(item.product_id),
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

export function salesOrderPdfUrl(token: string): string {
  return `${getSiteBaseUrl()}/api/orders/so/${encodeURIComponent(token)}/pdf`;
}

export function adminOrdersUrl(): string {
  return `${getSiteBaseUrl()}/admin/orders`;
}

export function formatSignedTimestamp(iso: string): { central: string; utc: string; combined: string } {
  const date = new Date(iso);
  const central = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(date);
  const utc = new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(date);
  return { central, utc, combined: `${central} · ${utc}` };
}

type SendEmailFn = (payload: EmailPayload) => Promise<EmailResult>;

let sendEmailImpl: SendEmailFn = sendEmail;

export function setOrderToCashSendEmailForTests(fn: SendEmailFn | null): void {
  sendEmailImpl = fn ?? sendEmail;
}

async function sendOpsEmail(payload: EmailPayload): Promise<EmailResult> {
  return sendEmailImpl(payload);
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
    "Your freight-included Bandit Wire quote is ready. Review the Sales Order, accept it, and pay by card or ACH on the same page.",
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
     <p>Your freight-included quote is ready. Review the Sales Order, accept it, and pay by card or ACH on the same page.</p>
     <p>Questions? Reply to this email or write <a href="mailto:jason@banditwire.com">jason@banditwire.com</a>.</p>`,
    {
      productImage: EMAIL_IMAGE_SINGLE_LOOP,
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
  const trackingHref = order.tracking_url?.trim() || null;
  const subject = `Bandit Wire shipment update${order.sales_order_number ? ` · ${order.sales_order_number}` : ""}`;
  const text = [
    `Hi ${order.customer_name || order.company || "there"},`,
    "",
    "Your Bandit Wire order is on the way.",
    order.sales_order_number ? `Sales Order: ${order.sales_order_number}` : null,
    order.carrier_name ? `Carrier: ${order.carrier_name}` : null,
    order.pro_bol_number ? `PRO / BOL: ${order.pro_bol_number}` : null,
    trackingHref ? `Track shipment: ${trackingHref}` : null,
    order.pickup_date ? `Ship date: ${order.pickup_date}` : null,
    order.estimated_delivery_date ? `Estimated delivery: ${order.estimated_delivery_date}` : null,
    `Ship to: ${shipTo(order)}`,
    "",
    "Questions? Reply to this email or write jason@banditwire.com.",
    "",
    "Bandit Wire LLC",
    "Nationwide delivery",
    "857-422-6348",
  ]
    .filter(Boolean)
    .join("\n");

  const html = wrapEmailHtml(
    "Your order is on the way",
    `<p>Hi ${escapeHtml(order.customer_name || order.company || "there")},</p>
     <p>Your Bandit Wire order has shipped. Tracking details are below.</p>
     ${
       trackingHref
         ? `<p><a href="${escapeHtml(trackingHref)}" style="color:#15803D;font-weight:700;">Track this shipment</a></p>`
         : ""
     }`,
    {
      items: order.items,
      cards: [
        {
          title: "Shipment",
          rows: [
            { label: "Sales Order", value: order.sales_order_number },
            { label: "Carrier", value: order.carrier_name },
            { label: "PRO / BOL", value: order.pro_bol_number },
            { label: "Tracking", value: trackingHref },
            { label: "Ship date", value: order.pickup_date },
            { label: "ETA", value: order.estimated_delivery_date },
            { label: "Ship to", value: shipTo(order) },
          ],
        },
      ],
      cta: trackingHref ? { href: trackingHref, label: "Track this shipment" } : null,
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
      productImage: EMAIL_IMAGE_BOUQUET,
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

export function buildInternalSalesOrderSignedEmail(order: WireOpsOrder): {
  subject: string;
  text: string;
  html: string;
} {
  if (!order.sales_order_token || !order.sales_order_number || !order.sales_order_signed_at) {
    throw new Error("Signed Sales Order identity is required before sending the internal alert.");
  }
  const total =
    order.customer_delivered_total_cents == null ? "—" : formatUsdFromCents(order.customer_delivered_total_cents);
  const signedAt = formatSignedTimestamp(order.sales_order_signed_at);
  const adminUrl = adminOrdersUrl();
  const pdfUrl = salesOrderPdfUrl(order.sales_order_token);
  const subject = `Sales Order signed · ${order.sales_order_number} · ${order.company || order.customer_name || "customer"}`;
  const text = [
    `${order.sales_order_number} was accepted. ${
      order.paid_at || order.stripe_payment_status === "paid"
        ? "Payment received."
        : order.stripe_payment_status === "processing"
          ? "ACH payment is processing."
          : "Payment is still pending."
    } Issue the vendor PO when you are ready — this alert does not create a PO.`,
    "",
    `Sales Order: ${order.sales_order_number}`,
    `Customer: ${order.customer_name || ""}`,
    `Company: ${order.company || ""}`,
    `Customer email: ${order.email || ""}`,
    `Ship-to: ${shipTo(order)}`,
    `ZIP: ${order.delivery_zip || ""}`,
    "",
    `Signer name: ${order.sales_order_signed_by_name || ""}`,
    `Signer title: ${order.sales_order_signed_by_title || ""}`,
    `Signed: ${signedAt.combined}`,
    `Signer IP: ${order.sales_order_signature_ip || "not captured"}`,
    "",
    `Items:\n${itemLines(order) || "See Sales Order."}`,
    `Customer delivered total: ${total}`,
    "",
    `Open Order-to-Cash: ${adminUrl}`,
    `Signed Sales Order PDF: ${pdfUrl}`,
  ].join("\n");

  const html = wrapEmailHtml(
    `Sales Order signed · ${order.sales_order_number}`,
    `<p>${escapeHtml(order.sales_order_number)} was accepted. ${
      order.paid_at || order.stripe_payment_status === "paid"
        ? "Payment received."
        : order.stripe_payment_status === "processing"
          ? "ACH payment is processing."
          : "Payment is still pending."
    } Issue the vendor PO when you are ready.</p>
     <p><a href="${escapeHtml(pdfUrl)}">Open signed Sales Order PDF</a></p>`,
    {
      productImage: EMAIL_IMAGE_FULL_PALLET,
      items: order.items,
      cards: [
        {
          title: "Customer",
          rows: [
            { label: "Sales Order", value: order.sales_order_number },
            { label: "Customer", value: order.customer_name },
            { label: "Company", value: order.company },
            { label: "Customer email", value: order.email },
            { label: "Ship-to", value: shipTo(order) },
            { label: "ZIP", value: order.delivery_zip },
          ],
        },
        {
          title: "Signature",
          rows: [
            { label: "Signer name", value: order.sales_order_signed_by_name },
            { label: "Signer title", value: order.sales_order_signed_by_title },
            { label: "Signed", value: signedAt.combined },
            { label: "Signer IP", value: order.sales_order_signature_ip || "not captured" },
          ],
        },
        {
          title: "Order",
          rows: [
            ...order.items.map((item) => ({
              label: `${item.quantity} ${item.quantity === 1 ? "unit" : "units"}`,
              value: `${item.product_name}${item.package_label ? ` · ${item.package_label}` : ""}`,
            })),
            { label: "Delivered total", value: total },
          ],
        },
      ],
      cta: { href: adminUrl, label: "Open Order-to-Cash" },
    }
  );

  return { subject, text, html };
}

export function buildCustomerSalesOrderSignedEmail(order: WireOpsOrder): {
  subject: string;
  text: string;
  html: string;
  from: string;
  replyTo: string;
} {
  if (!order.sales_order_token || !order.sales_order_number || !order.sales_order_signed_at) {
    throw new Error("Signed Sales Order identity is required before emailing the customer.");
  }
  const total =
    order.customer_delivered_total_cents == null ? "—" : formatUsdFromCents(order.customer_delivered_total_cents);
  const signedAt = formatSignedTimestamp(order.sales_order_signed_at);
  const pdfUrl = salesOrderPdfUrl(order.sales_order_token);
  const viewUrl = salesOrderUrl(order.sales_order_token);
  const subject = `Bandit Wire signed Sales Order ${order.sales_order_number}`;
  const text = [
    `Hi ${order.customer_name || order.company || "there"},`,
    "",
    "Thank you for accepting your Bandit Wire Sales Order. A copy is ready to view or download.",
    "",
    `Sales Order: ${order.sales_order_number}`,
    `Delivered total: ${total}`,
    `Signed by: ${order.sales_order_signed_by_name || ""}`,
    `Signed: ${signedAt.combined}`,
    `Ship to: ${shipTo(order)}`,
    "",
    `View Sales Order: ${viewUrl}`,
    `Download signed PDF: ${pdfUrl}`,
    "",
    "Questions? Reply to this email or write jason@banditwire.com.",
    "",
    "Bandit Wire LLC",
    "Nationwide delivery",
  ].join("\n");

  const html = wrapEmailHtml(
    `Signed Sales Order ${order.sales_order_number}`,
    `<p>Hi ${escapeHtml(order.customer_name || order.company || "there")},</p>
     <p>Thank you for accepting your Bandit Wire Sales Order. A copy is ready to view or download.</p>
     <p><a href="${escapeHtml(pdfUrl)}">Download signed Sales Order PDF</a></p>
     <p>Questions? Reply to this email or write <a href="mailto:jason@banditwire.com">jason@banditwire.com</a>.</p>`,
    {
      productImage: EMAIL_IMAGE_FULL_PALLET,
      items: order.items,
      cards: [
        {
          title: "Signed Sales Order",
          rows: [
            { label: "Number", value: order.sales_order_number },
            { label: "Delivered total", value: total },
            { label: "Signed by", value: order.sales_order_signed_by_name },
            { label: "Signed", value: signedAt.combined },
            { label: "Ship to", value: shipTo(order) },
          ],
        },
      ],
      cta: { href: viewUrl, label: "View signed Sales Order" },
    }
  );

  assertCustomerSafe(text, html);
  return { subject, text, html, from: orderFromEmail() || BANDIT_ORDERS_FROM, replyTo: BANDIT_REPLY_TO };
}

export async function sendSalesOrderSignedEmails(order: WireOpsOrder): Promise<void> {
  try {
    const internal = buildInternalSalesOrderSignedEmail(order);
    const sent = await sendOpsEmail({
      to: orderNotifyEmail(),
      subject: internal.subject,
      text: internal.text,
      html: internal.html,
      tags: ["sales-order-signed-internal"],
    });
    if (!sent.ok) {
      console.error("sales order signed internal email failed", sent.error);
    }
  } catch (error) {
    console.error("sales order signed internal email failed", error);
  }

  if (!order.email) return;

  try {
    const customer = buildCustomerSalesOrderSignedEmail(order);
    const sent = await sendOpsEmail({
      to: order.email,
      subject: customer.subject,
      text: customer.text,
      html: customer.html,
      from: customer.from,
      replyTo: customer.replyTo,
      tags: ["sales-order-signed-customer"],
    });
    if (!sent.ok) {
      console.error("sales order signed customer email failed", sent.error);
    }
  } catch (error) {
    console.error("sales order signed customer email failed", error);
  }
}

export function vendorFreightSendPayload(
  order: WireOpsOrder,
  override?: { subject?: string; text?: string; vendor?: VendorFreightContact | null; quoteUrl?: string | null }
) {
  const draft = buildVendorFreightRequestDraft(order, override?.vendor, override?.quoteUrl);
  const text = withVendorFreightQuoteLink(override?.text?.trim() || draft.text, override?.quoteUrl);
  const html = override?.text?.trim()
    ? wrapEmailHtml(
        "Freight quote request",
        `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(text)}</pre>${
          override?.quoteUrl ? vendorFreightQuoteCtaHtml(override.quoteUrl) : ""
        }`,
        { productImage: EMAIL_IMAGE_FULL_PALLET, items: order.items }
      )
    : draft.html;
  return {
    to: vendorFreightRecipient(override?.vendor?.email),
    from: BANDIT_JASON_FROM,
    replyTo: BANDIT_REPLY_TO,
    bcc: "jason@oodaloli.com",
    subject: override?.subject?.trim() || draft.subject,
    text,
    html,
    tags: ["vendor-freight-request"],
  };
}

export { emailSummaryCard, productImageForWireItems };
