import { BRAND } from "@/lib/brand";
import { BANDIT_REPLY_TO, sendEmail, wrapEmailHtml } from "@/lib/email";
import { getSiteBaseUrl } from "@/lib/stripe";
import { vendorApplyUrl } from "@/lib/vendor-onboarding-shared";
import type { VendorRecord } from "@/lib/purchase-orders";

type VendorLike = VendorRecord;

function packetRows(vendor: VendorLike) {
  return [
    { label: "Legal name", value: vendor.name },
    { label: "DBA", value: vendor.dba_name },
    { label: "Contact", value: vendor.contact_name },
    { label: "Email", value: vendor.email },
    { label: "Phone", value: vendor.phone },
    { label: "Remittance email", value: vendor.remit_email },
    { label: "Payment terms", value: vendor.payment_terms },
    { label: "Remittance method", value: vendor.remittance_method },
    { label: "Warehouse ZIPs", value: vendor.warehouse_zips.join(", ") || null },
    { label: "Lead time", value: vendor.lead_time_days != null ? `${vendor.lead_time_days} business days` : null },
    { label: "Product lines", value: vendor.product_lines.join(", ") || null },
    { label: "W-9", value: vendor.w9_storage_path ? "PDF uploaded" : "Vendor will upload via Mercury" },
  ];
}

export async function notifyAdminOfVendorPacket(vendor: VendorLike): Promise<void> {
  const adminUrl = `${getSiteBaseUrl()}/admin/vendors`;
  const text = [
    `A vendor setup packet was submitted by ${vendor.name}.`,
    `Contact: ${vendor.contact_name || "—"} · ${vendor.email || "—"} · ${vendor.phone || "—"}`,
    `Remittance email: ${vendor.remit_email || "—"}`,
    `Terms: ${vendor.payment_terms} · ${vendor.remittance_method}`,
    `W-9: ${vendor.w9_storage_path ? "PDF uploaded" : "Vendor will upload via Mercury"}`,
    "",
    "Review the packet, send the Mercury payment details link, then approve:",
    adminUrl,
  ].join("\n");

  await sendEmail({
    to: "jason@banditwire.com",
    bcc: "jason@oodaloli.com",
    from: "Bandit Wire <orders@banditwire.com>",
    replyTo: BANDIT_REPLY_TO,
    subject: `Vendor setup packet · ${vendor.name}`,
    text,
    html: wrapEmailHtml(
      `Vendor setup packet · ${vendor.name}`,
      `<p>A vendor submitted the Bandit Wire setup packet. Review it, send the secure Mercury remittance link, and approve the vendor before emailing a purchase order.</p>`,
      {
        cards: [{ title: "Setup packet", rows: packetRows(vendor) }],
        cta: { href: adminUrl, label: "Open vendor approvals" },
      }
    ),
    tags: ["vendor-setup-packet"],
  });
}

export async function confirmVendorPacketReceipt(vendor: VendorLike): Promise<void> {
  if (!vendor.email) return;
  const text = [
    `Thank you for submitting the Bandit Wire vendor setup packet for ${vendor.name}.`,
    "",
    "We received your company details. Next, Bandit Wire will send a secure Mercury link so you can enter ACH payment details. You do not need to send bank account numbers by email.",
    vendor.w9_storage_path
      ? "Your W-9 PDF is on file."
      : "If you still need to upload a W-9, you can do that through Mercury or reply to this email.",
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
      `<p>Thank you for submitting the Bandit Wire vendor setup packet for <strong>${vendor.name}</strong>.</p>
       <p>Next, we will send a secure Mercury link for your ACH payment details. You do not need to enter bank account numbers on the setup form or send them by email.</p>`,
      {
        cards: [{ title: "What we received", rows: packetRows(vendor) }],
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
    "Bandit Wire uses a short vendor setup packet so we can issue purchase orders and pay through Mercury.",
    `Open the packet here: ${url}`,
    "",
    "You will share company details, remittance email, warehouse ZIPs, and a W-9. Bank account numbers are collected later through a secure Mercury link.",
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
      `<p>${greeting}</p>
       <p>Bandit Wire uses a short vendor setup packet so we can issue purchase orders and pay through Mercury. Bank account numbers are collected later through a secure Mercury link.</p>`,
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
       <ul>${vendors.map((vendor) => `<li>${vendor.name}</li>`).join("")}</ul>`,
      { cta: { href: adminUrl, label: "Open vendor approvals" } }
    ),
    tags: ["vendor-setup-reminder"],
  });
}
