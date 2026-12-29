/**
 * Internal + vendor email helpers for purchase orders.
 * Vendor cost stays inside the attached PDF and admin-only messages.
 */
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { formatUsdFromCents } from "@/lib/pricing";
import { getSiteBaseUrl } from "@/lib/stripe";
import { generatePurchaseOrderPdf } from "@/lib/po-pdf";
import { archivePurchaseOrderPdf } from "@/lib/po-drive";
import type { PurchaseOrderRecord } from "@/lib/purchase-orders";
import { vendorFacingSkuLabel } from "@/lib/bandit-sku";
import { vendorApprovalGateForPurchaseOrder } from "@/lib/vendor-onboarding";

export function adminAlertEmail(): string {
  return (
    process.env.ADMIN_ALERT_EMAIL?.trim() ||
    process.env.ORDER_NOTIFY_EMAIL?.trim() ||
    orderNotifyEmail() ||
    "jason@oodaloli.com"
  );
}

function pdfAttachment(po: PurchaseOrderRecord, pdfBytes: Uint8Array) {
  return {
    filename: `${po.po_number}.pdf`,
    content: Buffer.from(pdfBytes).toString("base64"),
  };
}

export async function notifyAdminOfDraftPurchaseOrder(po: PurchaseOrderRecord): Promise<void> {
  const pdfBytes = await generatePurchaseOrderPdf(po);
  await archivePurchaseOrderPdf(po, pdfBytes).catch((error) => {
    console.error("PO Drive archive hook failed", error);
  });

  const adminUrl = `${getSiteBaseUrl()}/admin/purchase-orders`;
  const tbd = po.line_items.some((item) => item.cost_tbd);
  const text = [
    `Draft purchase order ${po.po_number} is ready for review.`,
    `Vendor: ${po.vendor_name}`,
    `Status: ${po.status}`,
    `Payment terms: ${po.payment_terms}`,
    po.due_date ? `Due date: ${po.due_date}` : null,
    `Vendor total: ${formatUsdFromCents(po.total_cents)}${tbd ? " (one or more lines are $0.00 / TBD)" : ""}`,
    `Lines: ${po.line_items.map((item) => `${vendorFacingSkuLabel(item.sku, po.vendor_name)} × ${item.qty}`).join(", ")}`,
    po.stripe_session_id ? `Stripe session: ${po.stripe_session_id}` : null,
    po.stripe_invoice_id ? `Stripe invoice: ${po.stripe_invoice_id}` : null,
    "",
    `Review and send: ${adminUrl}`,
  ]
    .filter(Boolean)
    .join("\n");

  const recipients = Array.from(new Set([adminAlertEmail(), "orders@banditwire.com"].filter(Boolean)));
  await sendEmail({
    to: recipients,
    subject: `Draft PO ${po.po_number} · ${po.vendor_name}`,
    text,
    html: wrapEmailHtml(
      `Draft PO ${po.po_number}`,
      `<p>A vendor purchase order is ready for review.</p>`,
      {
        items: po.line_items.map((item) => ({ sku: vendorFacingSkuLabel(item.sku, po.vendor_name), name: item.description })),
        cards: [
          {
            title: "Purchase order",
            rows: [
              { label: "PO", value: po.po_number },
              { label: "Vendor", value: po.vendor_name },
              { label: "Terms", value: po.payment_terms },
              { label: "Due date", value: po.due_date },
              { label: "Vendor total", value: `${formatUsdFromCents(po.total_cents)}${tbd ? " (TBD lines)" : ""}` },
              { label: "Lines", value: po.line_items.map((item) => `${vendorFacingSkuLabel(item.sku, po.vendor_name)} × ${item.qty}`).join(", ") },
            ],
          },
        ],
        cta: { href: adminUrl, label: "Open AP tracker" },
      }
    ),
    tags: ["purchase-order-draft"],
    attachments: [pdfAttachment(po, pdfBytes)],
  });
}

async function vendorTrackingLinkForPurchaseOrder(po: PurchaseOrderRecord): Promise<string | null> {
  if (!po.order_id) return null;
  try {
    const { getOpsOrder } = await import("@/lib/order-to-cash");
    const { ensureVendorTrackingToken, vendorTrackingUrl } = await import("@/lib/vendor-tracking-link");
    const order = await getOpsOrder(po.order_id);
    if (!order) return null;
    const withToken = await ensureVendorTrackingToken(order.id);
    return withToken.vendor_tracking_token ? vendorTrackingUrl(withToken.vendor_tracking_token) : null;
  } catch (error) {
    console.error("vendor tracking link for PO failed", error);
    return null;
  }
}

export async function sendPurchaseOrderToVendor(po: PurchaseOrderRecord): Promise<{
  ok: boolean;
  emailId?: string;
  error?: string;
  trackingUrl?: string | null;
}> {
  const gate = await vendorApprovalGateForPurchaseOrder({ vendor_id: po.vendor_id });
  if (!gate.approved) {
    return { ok: false, error: gate.message || "Vendor is not approved for purchase orders." };
  }
  if (!po.vendor_email) {
    return { ok: false, error: "Vendor email is missing. Add a vendor email before sending." };
  }
  const pdfBytes = await generatePurchaseOrderPdf(po);
  await archivePurchaseOrderPdf(po, pdfBytes).catch((error) => {
    console.error("PO Drive archive hook failed", error);
  });
  const trackingUrl = await vendorTrackingLinkForPurchaseOrder(po);

  const text = [
    `Please find Bandit Wire LLC purchase order ${po.po_number} attached.`,
    `Payment terms: ${po.payment_terms}`,
    po.due_date ? `Due date: ${po.due_date}` : null,
    "",
    "Ship to the drop-ship customer listed on the PO.",
    "Please confirm receipt and the expected ship date.",
    trackingUrl ? `Submit tracking in one click (no login): ${trackingUrl}` : null,
    "",
    "Bandit Wire LLC",
    "Nationwide delivery",
    "orders@banditwire.com",
    "857-422-6348",
  ]
    .filter(Boolean)
    .join("\n");

  const result = await sendEmail({
    to: po.vendor_email,
    subject: `Bandit Wire LLC Purchase Order ${po.po_number}`,
    text,
    html: wrapEmailHtml(
      `Purchase Order ${po.po_number}`,
      `<p>Please find Bandit Wire LLC purchase order <strong>${po.po_number}</strong> attached.</p>
       <p>Ship to the drop-ship customer listed on the PO and confirm receipt and the expected ship date.</p>
       ${
         trackingUrl
           ? `<p>When the order ships, submit carrier and PRO / tracking in one click. No login is required.</p>`
           : ""
       }`,
      {
        items: po.line_items.map((item) => ({ sku: vendorFacingSkuLabel(item.sku, po.vendor_name), name: item.description })),
        cards: [
          {
            title: "Purchase order",
            rows: [
              { label: "PO", value: po.po_number },
              { label: "Payment terms", value: po.payment_terms },
              { label: "Due date", value: po.due_date },
            ],
          },
        ],
        cta: trackingUrl ? { href: trackingUrl, label: "Submit tracking" } : null,
      }
    ),
    tags: ["purchase-order-vendor"],
    from: "Jason Dunn <jason@banditwire.com>",
    replyTo: "jason@banditwire.com",
    attachments: [pdfAttachment(po, pdfBytes)],
  });

  if (!result.ok) return { ok: false, error: result.error || "Unable to send vendor email." };
  return { ok: true, emailId: result.id, trackingUrl };
}
