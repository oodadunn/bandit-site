/**
 * Public vendor tracking submission links.
 * Token-authenticated, no login, no retail pricing or customer email.
 */
import { randomBytes } from "crypto";
import {
  appendOpsOrderActivity,
  getOpsOrder,
  getOpsOrderByVendorTrackingToken,
  updateOpsOrder,
  type WireOpsOrder,
} from "@/lib/order-to-cash";
import { getSiteBaseUrl } from "@/lib/stripe";
import { vendorFacingSkuLabel } from "@/lib/bandit-sku";
import { sendEmail, wrapEmailHtml, escapeHtml } from "@/lib/email";
import { orderNotifyEmail } from "@/lib/email";
import { buildShippedUpdateEmail } from "@/lib/order-to-cash-emails";

export const VENDOR_TRACKING_TOKEN_TTL_MS = 45 * 24 * 60 * 60 * 1000;

export function generateVendorTrackingToken(): string {
  return randomBytes(32).toString("hex");
}

export function vendorTrackingUrl(token: string): string {
  return `${getSiteBaseUrl()}/vendor-tracking/${encodeURIComponent(token)}`;
}

export function vendorTrackingTokenExpiresAt(from = new Date()): string {
  return new Date(from.getTime() + VENDOR_TRACKING_TOKEN_TTL_MS).toISOString();
}

export function isVendorTrackingToken(value: string | null | undefined): boolean {
  return Boolean(value && /^[a-f0-9]{32,128}$/i.test(value.trim()));
}

export type VendorTrackingPublicView = {
  po_number: string | null;
  sales_order_number: string | null;
  destination: string;
  receiving_label: string;
  items: Array<{ sku: string; name: string; quantity: number }>;
  open: boolean;
  closed_message: string | null;
  submitted: {
    carrier_name: string | null;
    pro_bol_number: string | null;
    tracking_url: string | null;
    ship_date: string | null;
  } | null;
};

function tokenExpired(order: WireOpsOrder): boolean {
  if (!order.vendor_tracking_token_expires_at) return false;
  return Date.parse(order.vendor_tracking_token_expires_at) < Date.now();
}

export async function ensureVendorTrackingToken(orderId: string): Promise<WireOpsOrder> {
  const order = await getOpsOrder(orderId);
  if (!order) throw new Error("Order not found.");
  if (order.vendor_tracking_token && !tokenExpired(order)) return order;
  return updateOpsOrder(order.id, {
    vendor_tracking_token: generateVendorTrackingToken(),
    vendor_tracking_token_expires_at: vendorTrackingTokenExpiresAt(),
  });
}

export function toVendorTrackingPublicView(order: WireOpsOrder, poNumber?: string | null): VendorTrackingPublicView {
  const expired = tokenExpired(order);
  const closed = expired || ["delivered", "vendor_paid"].includes(order.ops_status);
  return {
    po_number: poNumber ?? null,
    sales_order_number: order.sales_order_number,
    destination: [order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", "),
    receiving_label:
      order.receiving_access === "liftgate"
        ? "Liftgate needed"
        : order.receiving_access === "commercial_dock"
          ? "Commercial dock"
          : "Receiving access not specified",
    items: order.items.map((item) => ({
      sku: vendorFacingSkuLabel(item.product_id),
      name: item.product_name,
      quantity: item.quantity,
    })),
    open: !closed,
    closed_message: expired
      ? "This tracking link has expired."
      : closed
        ? "This shipment is already closed."
        : null,
    submitted: order.carrier_name || order.pro_bol_number
      ? {
          carrier_name: order.carrier_name,
          pro_bol_number: order.pro_bol_number,
          tracking_url: order.tracking_url,
          ship_date: order.pickup_date,
        }
      : null,
  };
}

export async function loadPublicVendorTracking(token: string): Promise<VendorTrackingPublicView | null> {
  if (!isVendorTrackingToken(token)) return null;
  const order = await getOpsOrderByVendorTrackingToken(token);
  if (!order || tokenExpired(order)) return null;
  let poNumber: string | null = null;
  if (order.vendor_purchase_order_id) {
    try {
      const { getPurchaseOrder } = await import("@/lib/purchase-orders");
      poNumber = (await getPurchaseOrder(order.vendor_purchase_order_id))?.po_number ?? null;
    } catch {
      poNumber = null;
    }
  }
  return toVendorTrackingPublicView(order, poNumber);
}

export async function submitPublicVendorTracking(
  token: string,
  input: { carrier_name?: unknown; pro_bol_number?: unknown; tracking_url?: unknown; ship_date?: unknown }
): Promise<{ ok: true; view: VendorTrackingPublicView } | { ok: false; status: number; error: string }> {
  if (!isVendorTrackingToken(token)) {
    return { ok: false, status: 404, error: "This tracking link is invalid or has expired." };
  }
  const order = await getOpsOrderByVendorTrackingToken(token);
  if (!order || tokenExpired(order)) {
    return { ok: false, status: 404, error: "This tracking link is invalid or has expired." };
  }
  if (["delivered", "vendor_paid"].includes(order.ops_status)) {
    return { ok: false, status: 400, error: "This shipment is already closed." };
  }
  const carrier = String(input.carrier_name ?? "").trim();
  const pro = String(input.pro_bol_number ?? "").trim();
  const trackingUrl = String(input.tracking_url ?? "").trim();
  const shipDate = String(input.ship_date ?? "").trim();
  if (!carrier || !pro) {
    return { ok: false, status: 400, error: "Enter the carrier name and PRO / tracking number." };
  }
  if (trackingUrl && !/^https?:\/\//i.test(trackingUrl)) {
    return { ok: false, status: 400, error: "Tracking URL must start with http:// or https://." };
  }

  const updated = await updateOpsOrder(order.id, {
    carrier_name: carrier,
    pro_bol_number: pro,
    tracking_url: trackingUrl || null,
    pickup_date: shipDate || order.pickup_date,
    ops_status: "in_transit",
  });
  await appendOpsOrderActivity(order.id, {
    actor: "vendor",
    action: "vendor_tracking_submitted",
    detail: `${carrier} · ${pro}`,
    metadata: { tracking_url: trackingUrl || null, ship_date: shipDate || null },
  });

  try {
    await sendEmail({
      to: orderNotifyEmail(),
      subject: `Vendor tracking submitted · ${updated.sales_order_number || updated.id}`,
      text: [
        "A vendor submitted shipment tracking.",
        `Sales Order: ${updated.sales_order_number || "—"}`,
        `Carrier: ${carrier}`,
        `PRO / tracking: ${pro}`,
        trackingUrl ? `Tracking URL: ${trackingUrl}` : null,
        shipDate ? `Ship date: ${shipDate}` : null,
        "",
        `Open Order-to-Cash: ${getSiteBaseUrl()}/admin/orders`,
      ]
        .filter(Boolean)
        .join("\n"),
      html: wrapEmailHtml(
        "Vendor tracking submitted",
        `<p>A vendor submitted shipment tracking for ${escapeHtml(updated.sales_order_number || "this order")}.</p>`,
        {
          cards: [
            {
              title: "Shipment",
              rows: [
                { label: "Sales Order", value: updated.sales_order_number },
                { label: "Carrier", value: carrier },
                { label: "PRO / tracking", value: pro },
                { label: "Tracking URL", value: trackingUrl || null },
                { label: "Ship date", value: shipDate || null },
              ],
            },
          ],
          cta: { href: `${getSiteBaseUrl()}/admin/orders`, label: "Open Order-to-Cash" },
        }
      ),
      tags: ["vendor-tracking-internal"],
    });
  } catch (error) {
    console.error("vendor tracking internal email failed", error);
  }

  if (updated.email && !order.shipped_notified_at) {
    try {
      const email = buildShippedUpdateEmail(updated);
      const sent = await sendEmail({
        to: updated.email,
        subject: email.subject,
        text: email.text,
        html: email.html,
        from: email.from,
        replyTo: email.replyTo,
        tags: ["customer-shipped"],
      });
      if (sent.ok) {
        await updateOpsOrder(updated.id, { shipped_notified_at: new Date().toISOString() });
      }
    } catch (error) {
      console.error("customer shipped email after vendor tracking failed", error);
    }
  }

  const refreshed = (await getOpsOrder(updated.id)) ?? updated;
  return { ok: true, view: toVendorTrackingPublicView(refreshed) };
}
