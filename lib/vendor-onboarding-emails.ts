import { BRAND } from "@/lib/brand";
import { BANDIT_REPLY_TO, sendEmail, wrapEmailHtml } from "@/lib/email";
import { getSiteBaseUrl } from "@/lib/stripe";
import {
  VENDOR_BANKING_FOLLOW_UP_NOTICE,
  VENDOR_PORTAL_PATH,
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
      value:
        audience === "admin" && isCheckRemittanceMethod(vendor.remittance_method)
          ? vendor.remit_mailing_address
          : null,
    },
    { label: "Warehouse ZIPs", value: vendor.warehouse_zips.join(", ") || null },
    { label: "Lead time", value: vendor.lead_time_days != null ? `${vendor.lead_time_days} business days` : null },
    { label: "Products & services supplied", value: vendor.product_lines.join(", ") || null },
    {
      label: "W-9",
      value:
        audience === "vendor"
          ? "Collected in the banking partner follow-up"
          : vendor.w9_storage_path
            ? "PDF uploaded"
            : vendor.w9_received_at
              ? "On file"
              : "Pending Mercury Invite Recipient",
    },
  ];
  return rows;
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
    isCheckRemittanceMethod(vendor.remittance_method) && vendor.remit_mailing_address
      ? `Remittance mailing address: ${vendor.remit_mailing_address}`
      : null,
    `W-9: ${vendor.w9_received_at ? "On file" : "Pending Mercury Invite Recipient"}`,
    "",
    `Send Mercury Invite Recipient (with W-9 request checked) to ${vendor.remit_email || "the AR email"}, then check both boxes once Mercury confirms.`,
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
      `<p>A vendor submitted the Bandit Wire setup packet. Send Mercury Invite Recipient (with W-9 request checked) to ${escapeHtml(
        vendor.remit_email || "the AR email"
      )}, then check both boxes once Mercury confirms and approve the vendor before emailing a purchase order.</p>${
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
  const portalUrl = `${getSiteBaseUrl()}${VENDOR_PORTAL_PATH}`;
  const text = [
    `Thank you for submitting the Bandit Wire vendor setup packet for ${vendor.name}.`,
    "",
    "We received your company details.",
    VENDOR_BANKING_FOLLOW_UP_NOTICE,
    "",
    `Open Your Vendor Portal: ${portalUrl}`,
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
       <p>${escapeHtml(VENDOR_BANKING_FOLLOW_UP_NOTICE)}</p>
       <p>Your Vendor Portal account is ready. Use the button below for a password-free sign-in.</p>`,
      {
        cards: [{ title: "What we received", rows: packetRows(vendor, "vendor") }],
        cta: { href: portalUrl, label: "Open Your Vendor Portal" },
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
    "You will share company details, remittance email, warehouse ZIPs, and logistics information.",
    VENDOR_BANKING_FOLLOW_UP_NOTICE,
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
       <p>Bandit Wire uses a short vendor setup packet so we can issue purchase orders and arrange payment. You will share company details, remittance email, warehouse ZIPs, and logistics information.</p>
       <p>${escapeHtml(VENDOR_BANKING_FOLLOW_UP_NOTICE)}</p>`,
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
