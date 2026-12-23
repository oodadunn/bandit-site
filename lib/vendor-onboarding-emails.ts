import { BRAND } from "@/lib/brand";
import { BANDIT_REPLY_TO, sendEmail, wrapEmailHtml } from "@/lib/email";
import { getSiteBaseUrl } from "@/lib/stripe";
import {
  VENDOR_ACH_FOLLOW_UP_NOTICE,
  VENDOR_CHECK_REMITTANCE_NOTICE,
  isAchRemittanceMethod,
  isCheckRemittanceMethod,
  isExceptionVendorPaymentTerms,
  vendorApplyUrl,
  vendorRemittanceMethodLabel,
} from "@/lib/vendor-onboarding-shared";
import type { VendorRecord } from "@/lib/purchase-orders";

type VendorLike = VendorRecord;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function packetRows(vendor: VendorLike, audience: "vendor" | "admin") {
  const rows = [
    { label: "Legal name", value: vendor.name },
    { label: "DBA", value: vendor.dba_name },
    { label: "Contact", value: vendor.contact_name },
    { label: "Email", value: vendor.email },
    { label: "Phone", value: vendor.phone },
    { label: "Remittance email", value: vendor.remit_email },
    { label: "Payment terms", value: vendor.payment_terms },
    {
      label: "Remittance method",
      value: audience === "vendor" ? vendorRemittanceMethodLabel(vendor.remittance_method) : vendor.remittance_method,
    },
    {
      label: "Remittance mailing address",
      value: isCheckRemittanceMethod(vendor.remittance_method) ? vendor.remit_mailing_address : null,
    },
    { label: "Warehouse ZIPs", value: vendor.warehouse_zips.join(", ") || null },
    { label: "Lead time", value: vendor.lead_time_days != null ? `${vendor.lead_time_days} business days` : null },
    { label: "Product lines", value: vendor.product_lines.join(", ") || null },
    {
      label: "W-9",
      value: vendor.w9_storage_path
        ? "PDF uploaded"
        : audience === "vendor"
          ? isCheckRemittanceMethod(vendor.remittance_method)
            ? "Vendor will send later by email"
            : "Vendor will upload later through our banking partner"
          : "Vendor will upload via Mercury",
    },
  ];
  return rows;
}

function vendorFollowUpCopy(vendor: VendorLike): string {
  if (isAchRemittanceMethod(vendor.remittance_method)) {
    return VENDOR_ACH_FOLLOW_UP_NOTICE;
  }
  if (isCheckRemittanceMethod(vendor.remittance_method)) {
    return VENDOR_CHECK_REMITTANCE_NOTICE;
  }
  return "Bandit Wire will follow up if any additional payment details are needed.";
}

export async function notifyAdminOfVendorPacket(vendor: VendorLike): Promise<void> {
  const adminUrl = `${getSiteBaseUrl()}/admin/vendors`;
  const exceptionTerms = isExceptionVendorPaymentTerms(vendor.payment_terms);
  const text = [
    `A vendor setup packet was submitted by ${vendor.name}.`,
    `Contact: ${vendor.contact_name || "—"} · ${vendor.email || "—"} · ${vendor.phone || "—"}`,
    `Remittance email: ${vendor.remit_email || "—"}`,
    `Terms: ${vendor.payment_terms} · ${vendor.remittance_method}`,
    exceptionTerms ? `Exception terms — approval required: ${vendor.payment_terms}` : null,
    isCheckRemittanceMethod(vendor.remittance_method)
      ? `Remittance mailing address: ${vendor.remit_mailing_address || "—"}`
      : null,
    `W-9: ${vendor.w9_storage_path ? "PDF uploaded" : "Vendor will upload via Mercury"}`,
    "",
    "Review the packet, send the Mercury payment details link, then approve:",
    adminUrl,
  ]
    .filter((line) => line != null)
    .join("\n");

  await sendEmail({
    to: "jason@banditwire.com",
    bcc: "jason@oodaloli.com",
    from: "Bandit Wire <orders@banditwire.com>",
    replyTo: BANDIT_REPLY_TO,
    subject: exceptionTerms
      ? `Vendor setup packet · ${vendor.name} · Exception terms — approval required`
      : `Vendor setup packet · ${vendor.name}`,
    text,
    html: wrapEmailHtml(
      `Vendor setup packet · ${vendor.name}`,
      `<p>A vendor submitted the Bandit Wire setup packet. Review it, send the secure Mercury remittance link, and approve the vendor before emailing a purchase order.</p>${
        exceptionTerms
          ? `<p style="color:#b45309;font-weight:700;">Exception terms — approval required: ${escapeHtml(vendor.payment_terms)}</p>`
          : ""
      }`,
      {
        cards: [{ title: "Setup packet", rows: packetRows(vendor, "admin") }],
        cta: { href: adminUrl, label: "Open vendor approvals" },
      }
    ),
    tags: ["vendor-setup-packet"],
  });
}

export async function confirmVendorPacketReceipt(vendor: VendorLike): Promise<void> {
  if (!vendor.email) return;
  const followUp = vendorFollowUpCopy(vendor);
  const text = [
    `Thank you for submitting the Bandit Wire vendor setup packet for ${vendor.name}.`,
    "",
    "We received your company details.",
    followUp,
    vendor.w9_storage_path
      ? "Your W-9 PDF is on file."
      : isCheckRemittanceMethod(vendor.remittance_method)
        ? "If you still need to send a W-9, reply to this email with the PDF."
        : "If you still need to upload a W-9, you can send it through our banking partner or reply to this email.",
    "",
    BRAND.legalName,
    BRAND.fulfillment,
    BRAND.email,
    BRAND.phoneDisplay,
    BRAND.siteUrl,
  ].join("\n");

  await sendEmail({
    to: vendor.email,
    from: "Bandit Wire <orders@banditwire.com>",
    replyTo: BANDIT_REPLY_TO,
    subject: "We received your Bandit Wire vendor setup packet",
    text,
    html: wrapEmailHtml(
      "Vendor setup packet received",
      `<p>Thank you for submitting the Bandit Wire vendor setup packet for <strong>${escapeHtml(vendor.name)}</strong>.</p>
       <p>${escapeHtml(followUp)}</p>`,
      {
        cards: [{ title: "What we received", rows: packetRows(vendor, "vendor") }],
        footerNote: "Questions? Reply to this email or call 857-422-6348.",
      }
    ),
    tags: ["vendor-setup-confirmation"],
  });
}

export async function emailVendorSetupInvite(input: {
  to: string;
  vendorName?: string | null;
  token?: string | null;
}): Promise<{ ok: boolean; error?: string }> {
  const url = vendorApplyUrl(input.token);
  const greeting = input.vendorName ? `Hello ${input.vendorName},` : "Hello,";
  const text = [
    greeting,
    "",
    "Bandit Wire uses a short vendor setup packet so we can issue purchase orders and arrange payment.",
    `Open the packet here: ${url}`,
    "",
    "You will share company details, remittance email, warehouse ZIPs, and a W-9. If you select ACH (Direct Deposit), a separate follow-up email from our banking partner will arrive shortly after submission with a secure link to enter your routing and account numbers.",
    "",
    BRAND.legalName,
    BRAND.email,
    BRAND.phoneDisplay,
  ].join("\n");

  const result = await sendEmail({
    to: input.to,
    from: "Bandit Wire <orders@banditwire.com>",
    replyTo: BANDIT_REPLY_TO,
    subject: "Bandit Wire vendor setup packet",
    text,
    html: wrapEmailHtml(
      "Vendor setup packet",
      `<p>${escapeHtml(greeting)}</p>
       <p>Bandit Wire uses a short vendor setup packet so we can issue purchase orders and arrange payment. If you select ACH (Direct Deposit), a separate follow-up email from our banking partner will arrive shortly after submission with a secure link to enter your routing and account numbers.</p>`,
      { cta: { href: url, label: "Open vendor setup packet" } }
    ),
    tags: ["vendor-setup-invite"],
  });
  return { ok: result.ok, error: result.error };
}

export async function remindAdminOfPendingVendors(vendors: VendorLike[]): Promise<void> {
  if (!vendors.length) return;
  const adminUrl = `${getSiteBaseUrl()}/admin/vendors`;
  const lines = vendors.map((vendor) => {
    const missing = [
      vendor.w9_received_at ? null : "W-9",
      vendor.mercury_remittance_verified_at ? null : "Mercury remittance",
      isExceptionVendorPaymentTerms(vendor.payment_terms) ? "exception payment terms approval" : null,
      "approval decision",
    ].filter(Boolean);
    return `• ${vendor.name} — waiting on ${missing.join(", ")}`;
  });
  const text = [
    `${vendors.length} vendor setup packet${vendors.length === 1 ? "" : "s"} still need a decision.`,
    "",
    ...lines,
    "",
    `Review and approve or reject: ${adminUrl}`,
  ].join("\n");

  await sendEmail({
    to: "jason@banditwire.com",
    bcc: "jason@oodaloli.com",
    from: "Bandit Wire <orders@banditwire.com>",
    replyTo: BANDIT_REPLY_TO,
    subject: `Reminder: ${vendors.length} vendor packet${vendors.length === 1 ? "" : "s"} awaiting a decision`,
    text,
    html: wrapEmailHtml(
      "Vendor approvals still open",
      `<p>${vendors.length} vendor setup packet${vendors.length === 1 ? "" : "s"} still need a decision so they do not slip through.</p>
       <ul>${vendors
         .map((vendor) => {
           const exception = isExceptionVendorPaymentTerms(vendor.payment_terms)
             ? ` — Exception terms — approval required: ${escapeHtml(vendor.payment_terms)}`
             : "";
           return `<li>${escapeHtml(vendor.name)}${exception}</li>`;
         })
         .join("")}</ul>`,
      { cta: { href: adminUrl, label: "Open vendor approvals" } }
    ),
    tags: ["vendor-setup-reminder"],
  });
}
