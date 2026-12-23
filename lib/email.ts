/**
 * Transactional email helper.
 *
 * Sends through Resend when RESEND_API_KEY is present. Otherwise logs a
 * structured payload so local/dev and preview deploys never crash.
 *
 * HTML wrappers always use the Bandit Wire raccoon mark, a nationwide
 * signature, and never print a city/state headquarters line.
 */

import { getBoxWire, getStumpSpool, getWireSku } from "@/lib/wire-catalog";

export type EmailAttachment = {
  filename: string;
  content: string;
};

export type EmailPayload = {
  to: string | string[];
  subject: string;
  html: string;
  text: string;
  tags?: string[];
  from?: string;
  replyTo?: string;
  bcc?: string | string[];
  attachments?: EmailAttachment[];
};

export type EmailResult = {
  ok: boolean;
  transport: "resend" | "log";
  id?: string;
  error?: string;
};

export type EmailProductHint = {
  sku?: string | null;
  productId?: string | null;
  name?: string | null;
  product_name?: string | null;
  package_label?: string | null;
};

export type EmailProductImage = {
  src: string;
  alt: string;
};

export type EmailSummaryRow = {
  label: string;
  value: string | null | undefined;
};

export type WrapEmailOptions = {
  productImage?: EmailProductImage | null;
  items?: EmailProductHint[] | null;
  cards?: Array<{ title: string; rows: EmailSummaryRow[] }>;
  cta?: { href: string; label: string } | null;
  footerNote?: string | null;
};

export const BANDIT_EMAIL_LOGO_URL = "https://www.banditwire.com/apple-icon.png";
export const BANDIT_EMAIL_SITE_URL = "https://www.banditwire.com";
export const BANDIT_ORDERS_FROM = "Bandit Wire Orders <orders@banditwire.com>";
export const BANDIT_JASON_FROM = "Jason Dunn <jason@banditwire.com>";
export const BANDIT_REPLY_TO = "jason@banditwire.com";

export const EMAIL_IMAGE_SINGLE_LOOP: EmailProductImage = {
  src: "https://www.banditwire.com/images/bandit/single-loop-bundle-on-pallet.jpg",
  alt: "Single bundle of galvanized single-loop bale ties on a pallet",
};

export const EMAIL_IMAGE_FULL_PALLET: EmailProductImage = {
  src: "https://www.banditwire.com/images/bandit/single-loop-full-pallet-warehouse.jpg",
  alt: "Full pallet of stacked galvanized single-loop bale tie bundles",
};

export const EMAIL_IMAGE_TIES_FANNED: EmailProductImage = {
  src: "https://www.banditwire.com/images/bandit/single-loop-ties-fanned-slate.jpg",
  alt: "Fanned galvanized single-loop bale ties on dark charcoal slate",
};

export const EMAIL_IMAGE_BOUQUET: EmailProductImage = {
  src: "https://www.banditwire.com/images/bandit/single-loop-bouquet-macro-warehouse.jpg",
  alt: "Macro view of galvanized single-loop ends on stacked bale-tie coils",
};

export const EMAIL_IMAGE_STUMP_OR_BOX: EmailProductImage = {
  src: "https://www.banditwire.com/images/bandit/wire-pallet-stump-shipping.png",
  alt: "Pallet of baler wire beside a horizontal auto-tie wire spool",
};

export const EMAIL_IMAGE_FALLBACK: EmailProductImage = {
  src: "https://www.banditwire.com/images/bandit/hero-baler-wire-editorial.jpg",
  alt: "Dark forest-green vertical downstroke baler with two pallet-free five-wire OCC cardboard bales",
};

function fromAddress(): string {
  return process.env.ORDER_FROM_EMAIL?.trim() || BANDIT_ORDERS_FROM;
}

export function orderFromEmail(): string {
  return fromAddress();
}

export function pricingFromAddress(): string {
  return process.env.PRICING_FROM_EMAIL?.trim() || "Bandit Wire Pricing <pricing@banditwire.com>";
}

export function orderNotifyEmail(): string {
  return process.env.ORDER_NOTIFY_EMAIL?.trim() || "jason@oodaloli.com";
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function hintText(item: EmailProductHint): string {
  return [item.sku, item.productId, item.name, item.product_name, item.package_label]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function productImageForWireItems(items?: EmailProductHint[] | null): EmailProductImage {
  if (!items?.length) return EMAIL_IMAGE_FALLBACK;
  let sawSingleLoop = false;
  let sawStumpOrBox = false;
  for (const item of items) {
    const sku = (item.sku || item.productId || "").trim();
    if (sku && getWireSku(sku)) {
      sawSingleLoop = true;
      continue;
    }
    if (sku && (getStumpSpool(sku) || getBoxWire(sku))) {
      sawStumpOrBox = true;
      continue;
    }
    const text = hintText(item);
    if (/stump|stem|auto-?tie|black annealed|high tensile|box wire|100-?lb|spool/.test(text)) {
      sawStumpOrBox = true;
    } else if (/single-?loop|bale tie|galvanized|\bgv\d/.test(text) || sku) {
      sawSingleLoop = true;
    }
  }
  if (sawStumpOrBox && !sawSingleLoop) return EMAIL_IMAGE_STUMP_OR_BOX;
  if (sawSingleLoop) return EMAIL_IMAGE_SINGLE_LOOP;
  return EMAIL_IMAGE_FALLBACK;
}

export function emailSummaryCard(title: string, rows: EmailSummaryRow[]): string {
  const body = rows
    .filter((row) => row.value)
    .map(
      (row) => `<tr>
        <td style="padding:8px 0;color:#4B5563;font-size:13px;width:38%;vertical-align:top;">${escapeHtml(row.label)}</td>
        <td style="padding:8px 0;color:#111827;font-size:14px;font-weight:600;vertical-align:top;">${escapeHtml(String(row.value))}</td>
      </tr>`
    )
    .join("");
  if (!body) return "";
  return `<div style="margin:16px 0;padding:14px 16px;border:1px solid #D1FAE5;border-radius:12px;background:#F0FDF4;">
    <p style="margin:0 0 8px;font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:#15803D;font-weight:700;">${escapeHtml(title)}</p>
    <table style="width:100%;border-collapse:collapse;">${body}</table>
  </div>`;
}

export function emailCtaButton(href: string, label: string): string {
  return `<p style="margin:20px 0 8px;"><a href="${escapeHtml(href)}" style="display:inline-block;background:#16A34A;color:#fff;padding:12px 18px;border-radius:8px;text-decoration:none;font-weight:700;">${escapeHtml(label)}</a></p>`;
}

export async function sendEmail(payload: EmailPayload): Promise<EmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const to = Array.isArray(payload.to) ? payload.to : [payload.to];

  if (!apiKey) {
    console.info(
      JSON.stringify({
        type: "email_log",
        transport: "log",
        to,
        subject: payload.subject,
        tags: payload.tags ?? [],
        from: payload.from?.trim() || fromAddress(),
        replyTo: payload.replyTo ?? null,
        attachments: payload.attachments?.map((file) => file.filename) ?? [],
        text: payload.text,
      })
    );
    return { ok: true, transport: "log" };
  }

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: payload.from?.trim() || fromAddress(),
        to,
        subject: payload.subject,
        html: payload.html,
        text: payload.text,
        tags: payload.tags?.map((name) => ({ name, value: "bandit-wire" })),
        ...(payload.replyTo ? { reply_to: payload.replyTo } : {}),
        ...(payload.bcc
          ? { bcc: Array.isArray(payload.bcc) ? payload.bcc : [payload.bcc] }
          : {}),
        ...(payload.attachments?.length ? { attachments: payload.attachments } : {}),
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      console.error("resend send failed", data);
      return { ok: false, transport: "resend", error: data.message || `Resend HTTP ${res.status}` };
    }
    return { ok: true, transport: "resend", id: data.id };
  } catch (error) {
    console.error("resend send error", error);
    return { ok: false, transport: "resend", error: error instanceof Error ? error.message : "send failed" };
  }
}

export function wrapEmailHtml(title: string, bodyHtml: string, options: WrapEmailOptions = {}): string {
  const image = options.productImage ?? productImageForWireItems(options.items);
  const cards = (options.cards ?? []).map((card) => emailSummaryCard(card.title, card.rows)).join("");
  const cta = options.cta ? emailCtaButton(options.cta.href, options.cta.label) : "";
  const footerNote = options.footerNote
    ? `<p style="margin:8px 0 0;color:#6B7280;font-size:12px;">${escapeHtml(options.footerNote)}</p>`
    : "";

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#0A0A0A;font-family:Inter,Arial,sans-serif;color:#111;">
    <div style="max-width:640px;margin:0 auto;background:#fff;border-radius:16px;overflow:hidden;">
      <div style="background:#0A0A0A;padding:18px 24px;display:flex;align-items:center;">
        <img src="${BANDIT_EMAIL_LOGO_URL}" width="48" height="48" alt="Bandit Wire" style="display:block;border-radius:10px;margin-right:12px;" />
        <div>
          <p style="margin:0;font-size:12px;letter-spacing:.16em;text-transform:uppercase;color:#39FF14;font-weight:700;">Bandit Wire</p>
          <p style="margin:4px 0 0;color:#D1D5DB;font-size:12px;">Nationwide bale ties and baler wire</p>
        </div>
      </div>
      <img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.alt)}" width="640" style="display:block;width:100%;max-height:240px;object-fit:cover;" />
      <div style="padding:24px;">
        <h1 style="font-size:22px;margin:0 0 16px;color:#111827;">${escapeHtml(title)}</h1>
        ${cards}
        ${bodyHtml}
        ${cta}
        <div style="margin-top:24px;padding-top:16px;border-top:1px solid #E5E7EB;color:#4B5563;font-size:13px;line-height:1.5;">
          <p style="margin:0;font-weight:700;color:#111827;">Bandit Wire LLC</p>
          <p style="margin:4px 0 0;">Nationwide delivery · <a href="mailto:orders@banditwire.com" style="color:#15803D;">orders@banditwire.com</a> · <a href="${BANDIT_EMAIL_SITE_URL}" style="color:#15803D;">banditwire.com</a></p>
          ${footerNote}
        </div>
      </div>
    </div>
  </body>
</html>`;
}
