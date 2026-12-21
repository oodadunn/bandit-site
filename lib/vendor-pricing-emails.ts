/**
 * Vendor-facing pricing emails and anti-loop guards.
 * These messages confirm vendor COST only. Never include retail, margin,
 * other vendors, or internal admin URLs.
 */
import { pricingFromAddress, wrapEmailHtml, type EmailPayload } from "@/lib/email";
import {
  formatVendorUnitCost,
  type VendorParseReview,
  type VendorPriceItem,
} from "@/lib/vendor-pricing-line-items";
import type { VendorProfile } from "@/lib/vendor-pricing-store";

export const VENDOR_PRICING_REPLY_TO = "orders@banditwire.com";

export type VendorEmailKind = "confirmation" | "clarifying" | "skipped";

export type VendorEmailOutcome = {
  kind: VendorEmailKind;
  sent: boolean;
  to: string | null;
  skipReason: string | null;
  questions: string[];
};

export type InboundMailHeaders = Record<string, string | null | undefined>;

const AUTO_LOCAL_PARTS = new Set([
  "mailer-daemon",
  "postmaster",
  "noreply",
  "no-reply",
  "no_reply",
  "donotreply",
  "do-not-reply",
  "do_not_reply",
]);

export function extractEmailAddress(value: string | null | undefined): string {
  if (!value) return "";
  const angle = value.match(/<([^>]+)>/);
  return (angle?.[1] || value).trim().toLowerCase();
}

function headerValue(headers: InboundMailHeaders | undefined, name: string): string {
  if (!headers) return "";
  const needle = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === needle) return String(value ?? "").trim();
  }
  return "";
}

export function vendorAutoReplySkipReason(input: {
  senderEmail: string;
  headers?: InboundMailHeaders;
}): string | null {
  const email = extractEmailAddress(input.senderEmail);
  if (!email.includes("@")) return "Sender email is missing.";

  const local = email.split("@")[0] || "";
  const domain = email.split("@")[1] || "";
  if (AUTO_LOCAL_PARTS.has(local) || local.includes("mailer-daemon") || local.includes("noreply") || local.includes("no-reply")) {
    return "Bounce or no-reply sender.";
  }
  if (domain === "banditwire.com" || domain.endsWith(".banditwire.com")) {
    return "Bandit Wire address.";
  }

  const autoSubmitted = headerValue(input.headers, "auto-submitted").toLowerCase();
  if (autoSubmitted && autoSubmitted !== "no") {
    return "Auto-Submitted header.";
  }
  if (headerValue(input.headers, "x-auto-response-suppress")) {
    return "X-Auto-Response-Suppress header.";
  }
  const precedence = headerValue(input.headers, "precedence").toLowerCase();
  if (precedence === "bulk" || precedence === "junk" || precedence === "auto_reply" || precedence === "list") {
    return "Automated precedence header.";
  }
  return null;
}

export function replySubject(subject?: string | null): string {
  const trimmed = (subject || "").trim();
  if (!trimmed) return "Re: Your Bandit Wire price update";
  if (/^re:\s*/i.test(trimmed)) return trimmed;
  return `Re: ${trimmed}`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function greetingName(vendor: VendorProfile): string {
  const contact = vendor.contact_name?.trim();
  if (contact && !/^vendor contact$/i.test(contact)) return contact.split(/\s+/)[0];
  return "there";
}

function itemRow(item: VendorPriceItem, effectiveDate: string | null): string {
  const lengthType = item.kind === "rate" ? item.typeLabel : item.length || item.typeLabel;
  const finish = item.kind === "rate" ? "—" : item.finish || "—";
  return `<tr>
    <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${escapeHtml(item.gauge || "—")}</td>
    <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${escapeHtml(lengthType)}</td>
    <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${escapeHtml(finish)}</td>
    <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${escapeHtml(formatVendorUnitCost(item))}</td>
    <td style="padding:8px 10px;border-bottom:1px solid #E5E7EB;">${escapeHtml(effectiveDate || "—")}</td>
  </tr>`;
}

function itemsTableHtml(items: VendorPriceItem[], effectiveDate: string | null): string {
  if (!items.length) return "";
  return `<table style="width:100%;border-collapse:collapse;font-size:14px;margin:16px 0;">
    <thead>
      <tr>
        <th align="left" style="padding:8px 10px;border-bottom:2px solid #16A34A;">Gauge</th>
        <th align="left" style="padding:8px 10px;border-bottom:2px solid #16A34A;">Length / type</th>
        <th align="left" style="padding:8px 10px;border-bottom:2px solid #16A34A;">Finish</th>
        <th align="left" style="padding:8px 10px;border-bottom:2px solid #16A34A;">Unit cost</th>
        <th align="left" style="padding:8px 10px;border-bottom:2px solid #16A34A;">Effective</th>
      </tr>
    </thead>
    <tbody>
      ${items.map((item) => itemRow(item, effectiveDate)).join("")}
    </tbody>
  </table>`;
}

function itemsTableText(items: VendorPriceItem[], effectiveDate: string | null): string[] {
  return items.map((item) => {
    const bits =
      item.kind === "rate"
        ? [item.typeLabel, formatVendorUnitCost(item), effectiveDate ? `effective ${effectiveDate}` : null]
        : [
            item.gauge,
            item.length,
            item.finish,
            formatVendorUnitCost(item),
            effectiveDate ? `effective ${effectiveDate}` : null,
          ];
    return `- ${bits.filter(Boolean).join(" · ")}`;
  });
}

const SIGN_OFF_TEXT = [
  "Thank you for keeping us updated — it makes ordering and fulfillment much smoother on our side.",
  "",
  "Bandit Wire Pricing",
  "Bandit Wire LLC",
  "Reply to this email if anything looks off, or write us at orders@banditwire.com.",
].join("\n");

const SIGN_OFF_HTML = `<p style="margin:20px 0 0;">Thank you for keeping us updated — it makes ordering and fulfillment much smoother on our side.</p>
  <p style="margin:16px 0 0;">Bandit Wire Pricing<br/>Bandit Wire LLC</p>
  <p style="margin:12px 0 0;color:#4B5563;font-size:13px;">Reply to this email if anything looks off, or write us at <a href="mailto:orders@banditwire.com">orders@banditwire.com</a>.</p>`;

export function buildVendorConfirmationEmail(input: {
  vendor: VendorProfile;
  to: string;
  subject?: string | null;
  review: VendorParseReview;
}): EmailPayload {
  const name = greetingName(input.vendor);
  const dateLine = input.review.effectiveDate
    ? ` We noted an effective date of ${input.review.effectiveDate}.`
    : "";
  const text = [
    `Hi ${name},`,
    "",
    `Thank you for sending your updated pricing. We received it and staged the update for a quick review before it goes live.${dateLine}`,
    "",
    "Here is what we read from your sheet:",
    ...itemsTableText(input.review.completeItems, input.review.effectiveDate),
    "",
    SIGN_OFF_TEXT,
  ].join("\n");

  const html = wrapEmailHtml(
    "We received your price update",
    `<p>Hi ${escapeHtml(name)},</p>
     <p>Thank you for sending your updated pricing. We received it and staged the update for a quick review before it goes live.${
       input.review.effectiveDate ? ` We noted an effective date of <strong>${escapeHtml(input.review.effectiveDate)}</strong>.` : ""
     }</p>
     <p>Here is what we read from your sheet:</p>
     ${itemsTableHtml(input.review.completeItems, input.review.effectiveDate)}
     ${SIGN_OFF_HTML}`
  );

  return {
    to: input.to,
    from: pricingFromAddress(),
    replyTo: VENDOR_PRICING_REPLY_TO,
    subject: replySubject(input.subject),
    html,
    text,
    tags: ["vendor-pricing-confirmation"],
  };
}

export function buildVendorClarifyingEmail(input: {
  vendor: VendorProfile;
  to: string;
  subject?: string | null;
  review: VendorParseReview;
}): EmailPayload {
  const name = greetingName(input.vendor);
  const readable = input.review.completeItems;
  const questions = input.review.questions.length
    ? input.review.questions
    : [
        "We didn't spot a price table in the email body — feel free to reply with the updated rates in plain text or CSV/PDF and we'll get it synced right away.",
      ];

  const text = [
    `Hi ${name},`,
    "",
    "Thank you for your email. We received it and want to make sure we record your rates correctly.",
    readable.length ? "" : null,
    readable.length ? "Here is what we were able to read cleanly:" : null,
    ...(readable.length ? itemsTableText(readable, input.review.effectiveDate) : []),
    "",
    "A few quick questions:",
    ...questions.map((question) => `- ${question}`),
    "",
    "You can reply in plain text or attach a CSV or PDF — whichever is easiest.",
    "",
    SIGN_OFF_TEXT,
  ]
    .filter((line) => line != null)
    .join("\n");

  const html = wrapEmailHtml(
    "Quick check on your price update",
    `<p>Hi ${escapeHtml(name)},</p>
     <p>Thank you for your email. We received it and want to make sure we record your rates correctly.</p>
     ${
       readable.length
         ? `<p>Here is what we were able to read cleanly:</p>${itemsTableHtml(readable, input.review.effectiveDate)}`
         : "<p>We didn't spot a complete price table we could stage yet.</p>"
     }
     <p>A few quick questions:</p>
     <ul>${questions.map((question) => `<li>${escapeHtml(question)}</li>`).join("")}</ul>
     <p>You can reply in plain text or attach a CSV or PDF — whichever is easiest.</p>
     ${SIGN_OFF_HTML}`
  );

  return {
    to: input.to,
    from: pricingFromAddress(),
    replyTo: VENDOR_PRICING_REPLY_TO,
    subject: replySubject(input.subject),
    html,
    text,
    tags: ["vendor-pricing-clarifying"],
  };
}

function visibleEmailText(payload: Pick<EmailPayload, "html" | "text" | "subject">): string {
  const htmlText = payload.html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/style="[^"]*"/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return `${payload.subject}\n${payload.text}\n${htmlText}`.toLowerCase();
}

export function vendorEmailContainsInternalLeak(payload: Pick<EmailPayload, "html" | "text" | "subject">): boolean {
  const blob = visibleEmailText(payload);
  return (
    /\b25\s*%/.test(blob) ||
    /\bmargin\b/.test(blob) ||
    /\bretail\b/.test(blob) ||
    blob.includes("/admin/") ||
    blob.includes("admin/pricing")
  );
}
