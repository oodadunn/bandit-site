/**
 * Public vendor freight quote links.
 * Authenticated only by the unguessable RFQ response token.
 * Never returns customer email, retail pricing, or Bandit Wire margin.
 */
import { getOpsOrder, type WireOpsOrder, type WireOrderItemRecord } from "@/lib/order-to-cash";
import { distinctVendorDeliveryNotes } from "@/lib/order-to-cash-emails";
import { formatUsdFromCents } from "@/lib/pricing";
import { listVendors } from "@/lib/purchase-orders";
import { getBoxWire, getStumpSpool, getWireSku } from "@/lib/wire-catalog";
import { vendorFacingSkuLabel } from "@/lib/bandit-sku";
import {
  getVendorRfqByResponseToken,
  listVendorRfqs,
  upsertVendorRfq,
  vendorRfqQuoteUrl,
  type VendorRfqRecord,
} from "@/lib/vendor-rfqs";
import {
  BANDIT_JASON_FROM,
  BANDIT_REPLY_TO,
  escapeHtml,
  sendEmail,
  wrapEmailHtml,
  type EmailPayload,
  type EmailResult,
} from "@/lib/email";
import { getSiteBaseUrl } from "@/lib/stripe";

export type VendorRfqPublicItem = {
  sku: string;
  name: string;
  gauge: string | null;
  length: string | null;
  ties_per_bundle: number | null;
  weight_lb: number | null;
  quantity: number;
  quantity_label: string;
  package_label: string | null;
};

export type VendorRfqPublicView = {
  vendor_name: string;
  vendor_contact_name: string | null;
  destination_city: string | null;
  destination_state: string | null;
  destination_zip: string | null;
  destination: string;
  receiving_type: string;
  delivery_notes: string | null;
  items: VendorRfqPublicItem[];
  quote_open: boolean;
  closed_message: string | null;
  submitted: {
    freight_cost: string | null;
    lead_time: string | null;
    origin_warehouse: string | null;
    notes: string | null;
  } | null;
};

export type VendorRfqSubmitInput = {
  freight_cost: unknown;
  lead_time: unknown;
  origin_warehouse?: unknown;
  notes?: unknown;
};

const CLOSED_OPS_STATUSES = new Set([
  "vendor_quoted",
  "customer_quoted",
  "sales_order_signed",
  "po_issued",
  "paid",
  "in_transit",
  "delivered",
  "vendor_paid",
]);

type SendEmailFn = (payload: EmailPayload) => Promise<EmailResult>;
let sendEmailImpl: SendEmailFn = sendEmail;

export function setVendorRfqLinkSendEmailForTests(fn: SendEmailFn | null): void {
  sendEmailImpl = fn ?? sendEmail;
}

export function vendorReceivingTypeLabel(order: Pick<WireOpsOrder, "receiving_access">): string {
  if (order.receiving_access === "liftgate") return "Liftgate delivery";
  if (order.receiving_access === "commercial_dock") return "Commercial dock";
  return "Receiving access not specified";
}

function quantityLabel(item: WireOrderItemRecord): string {
  const sku = getWireSku(item.product_id);
  if (sku?.bundlesPerGaylord && item.quantity >= sku.bundlesPerGaylord && item.quantity % sku.bundlesPerGaylord === 0) {
    const pallets = item.quantity / sku.bundlesPerGaylord;
    return `${item.quantity} bundles · ${pallets} pallet${pallets === 1 ? "" : "s"}`;
  }
  if (getStumpSpool(item.product_id)) {
    return `${item.quantity} spool${item.quantity === 1 ? "" : "s"}`;
  }
  if (getBoxWire(item.product_id)) {
    return `${item.quantity} box${item.quantity === 1 ? "" : "es"}`;
  }
  return `${item.quantity} bundle${item.quantity === 1 ? "" : "s"}`;
}

export function publicVendorRfqItem(item: WireOrderItemRecord): VendorRfqPublicItem {
  const tie = getWireSku(item.product_id);
  const spool = getStumpSpool(item.product_id);
  const box = getBoxWire(item.product_id);
  const rawGauge = item.gauge || (tie ? tie.gaugeLabel : spool ? String(spool.gauge) : box ? String(box.gauge) : null);
  const gauge = rawGauge ? (/\bga\b/i.test(rawGauge) ? rawGauge : `${rawGauge} ga`) : null;
  const length = item.length_ft != null ? `${item.length_ft} ft` : tie ? tie.lengthLabel : null;
  return {
    sku: vendorFacingSkuLabel(item.product_id),
    name: item.product_name,
    gauge,
    length,
    ties_per_bundle: tie?.tiesPerBundle ?? null,
    weight_lb: tie?.weightLb ?? spool?.weightLb ?? box?.weightLb ?? null,
    quantity: item.quantity,
    quantity_label: quantityLabel(item),
    package_label: item.package_label,
  };
}

function tokenExpired(rfq: VendorRfqRecord, now = Date.now()): boolean {
  if (!rfq.response_token_expires_at) return false;
  const expires = Date.parse(rfq.response_token_expires_at);
  return Number.isFinite(expires) && expires <= now;
}

export function vendorRfqQuoteWindowClosed(
  order: WireOpsOrder,
  rfq: VendorRfqRecord,
  siblingRfqs: VendorRfqRecord[]
): boolean {
  if (tokenExpired(rfq)) return true;
  if (rfq.status === "selected" || rfq.status === "declined") return true;
  if (siblingRfqs.some((row) => row.status === "selected")) return true;
  if (CLOSED_OPS_STATUSES.has(order.ops_status)) return true;
  return false;
}

function closedMessage(order: WireOpsOrder, rfq: VendorRfqRecord): string {
  if (tokenExpired(rfq)) {
    return "This freight quote link has expired. Reply to the original Bandit Wire email if you still need to send a quote.";
  }
  if (rfq.status === "selected") {
    return "Thank you. Bandit Wire already recorded this freight quote and the quote window for this order is closed.";
  }
  return "The quote window for this order has closed. Thank you for the freight quote you already submitted, or reply to the original email if Bandit Wire asked for an update.";
}

function submittedQuote(rfq: VendorRfqRecord): VendorRfqPublicView["submitted"] {
  if (rfq.freight_cost_cents == null && !rfq.lead_time && !rfq.origin_warehouse && !rfq.notes) return null;
  return {
    freight_cost: rfq.freight_cost_cents == null ? null : (rfq.freight_cost_cents / 100).toFixed(2),
    lead_time: rfq.lead_time,
    origin_warehouse: rfq.origin_warehouse,
    notes: rfq.notes,
  };
}

export async function loadPublicVendorRfq(token: string): Promise<VendorRfqPublicView | null> {
  const rfq = await getVendorRfqByResponseToken(token);
  if (!rfq) return null;
  const order = await getOpsOrder(rfq.order_id);
  if (!order) return null;
  const [vendors, siblings] = await Promise.all([listVendors(), listVendorRfqs(order.id)]);
  const vendor = vendors.find((row) => row.id === rfq.vendor_id);
  const destination = [order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", ");
  const closed = vendorRfqQuoteWindowClosed(order, rfq, siblings);
  return {
    vendor_name: vendor?.name || "Vendor",
    vendor_contact_name: vendor?.contact_name ?? null,
    destination_city: order.delivery_city,
    destination_state: order.delivery_state,
    destination_zip: order.delivery_zip,
    destination: destination || "Destination on file with Bandit Wire",
    receiving_type: vendorReceivingTypeLabel(order),
    delivery_notes: distinctVendorDeliveryNotes(order),
    items: order.items.map(publicVendorRfqItem),
    quote_open: !closed,
    closed_message: closed ? closedMessage(order, rfq) : null,
    submitted: submittedQuote(rfq),
  };
}

export function parseFreightCostCents(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    if (value <= 0) return null;
    return Math.round(value * 100);
  }
  if (typeof value !== "string") return null;
  const cleaned = value.replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const amount = Number(cleaned);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return Math.round(amount * 100);
}

function shortText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, max);
}

export async function submitPublicVendorRfqQuote(
  token: string,
  input: VendorRfqSubmitInput
): Promise<{ ok: true; view: VendorRfqPublicView } | { ok: false; status: number; error: string }> {
  const rfq = await getVendorRfqByResponseToken(token);
  if (!rfq) return { ok: false, status: 404, error: "This quote link is invalid or has expired." };
  const order = await getOpsOrder(rfq.order_id);
  if (!order) return { ok: false, status: 404, error: "This quote link is invalid or has expired." };
  const siblings = await listVendorRfqs(order.id);
  if (vendorRfqQuoteWindowClosed(order, rfq, siblings)) {
    return { ok: false, status: 409, error: closedMessage(order, rfq) };
  }

  const freightCostCents = parseFreightCostCents(input.freight_cost);
  const leadTime = shortText(input.lead_time, 200);
  if (freightCostCents == null) {
    return { ok: false, status: 400, error: "Enter the LTL freight cost in dollars." };
  }
  if (!leadTime) {
    return { ok: false, status: 400, error: "Enter a lead time or ship window." };
  }

  const originWarehouse = shortText(input.origin_warehouse, 120);
  const notes = shortText(input.notes, 2000);
  const delivered =
    rfq.wire_cost_cents != null ? Math.max(0, rfq.wire_cost_cents + freightCostCents) : freightCostCents;

  await upsertVendorRfq(order.id, rfq.vendor_id, {
    freight_cost_cents: freightCostCents,
    delivered_cost_cents: rfq.wire_cost_cents != null ? delivered : rfq.delivered_cost_cents,
    lead_time: leadTime,
    origin_warehouse: originWarehouse,
    notes,
    status: "quoted",
    quoted_at: new Date().toISOString(),
  });

  const vendors = await listVendors();
  const vendor = vendors.find((row) => row.id === rfq.vendor_id);
  await notifyVendorFreightQuoteSubmitted({
    vendorName: vendor?.name || "Vendor",
    freightCostCents,
    leadTime,
    originWarehouse,
    notes,
    destination: [order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", "),
  }).catch((error) => {
    console.error("vendor freight quote notification failed", error);
  });

  const view = await loadPublicVendorRfq(token);
  if (!view) return { ok: false, status: 500, error: "Quote saved, but the confirmation could not be loaded." };
  return { ok: true, view };
}

export function buildVendorFreightQuoteSubmittedEmail(input: {
  vendorName: string;
  freightCostCents: number;
  leadTime: string;
  originWarehouse?: string | null;
  notes?: string | null;
  destination?: string | null;
}): { subject: string; text: string; html: string } {
  const amount = formatUsdFromCents(input.freightCostCents);
  const adminUrl = `${getSiteBaseUrl()}/admin/orders`;
  const subject = `Vendor freight quote submitted · ${input.vendorName} · ${amount}`;
  const text = [
    `${input.vendorName} submitted a freight quote online.`,
    "",
    `Vendor: ${input.vendorName}`,
    `LTL freight: ${amount}`,
    `Lead time: ${input.leadTime}`,
    input.originWarehouse ? `Origin warehouse: ${input.originWarehouse}` : null,
    input.destination ? `Destination: ${input.destination}` : null,
    input.notes ? `Notes: ${input.notes}` : null,
    "",
    `Compare and approve: ${adminUrl}`,
  ]
    .filter((line) => line != null)
    .join("\n");
  const html = wrapEmailHtml(
    "Vendor freight quote submitted",
    `<p>${escapeHtml(input.vendorName)} submitted a freight quote online.</p>`,
    {
      cards: [
        {
          title: "Quote",
          rows: [
            { label: "Vendor", value: input.vendorName },
            { label: "LTL freight", value: amount },
            { label: "Lead time", value: input.leadTime },
            { label: "Origin warehouse", value: input.originWarehouse },
            { label: "Destination", value: input.destination },
            { label: "Notes", value: input.notes },
          ],
        },
      ],
      cta: { href: adminUrl, label: "Open Order-to-Cash" },
    }
  );
  return { subject, text, html };
}

async function notifyVendorFreightQuoteSubmitted(input: {
  vendorName: string;
  freightCostCents: number;
  leadTime: string;
  originWarehouse?: string | null;
  notes?: string | null;
  destination?: string | null;
}): Promise<void> {
  const email = buildVendorFreightQuoteSubmittedEmail(input);
  const sent = await sendEmailImpl({
    to: "jason@banditwire.com",
    bcc: "jason@oodaloli.com",
    from: BANDIT_JASON_FROM,
    replyTo: BANDIT_REPLY_TO,
    subject: email.subject,
    text: email.text,
    html: email.html,
    tags: ["vendor-freight-quote-submitted"],
  });
  if (!sent.ok) {
    console.error("vendor freight quote notification failed", sent.error);
  }
}

export { vendorRfqQuoteUrl };
