/**
 * Cloudflare Email Worker for pricing@banditwire.com
 *
 * Extracts sender, subject, text, and CSV/XLSX attachments, then forwards
 * them to POST /api/vendor-pricing/inbound with VENDOR_INBOUND_SECRET.
 */

import { parseInboundMime } from "../../../lib/inbound-mime";

export { headerValue, parseInboundMime } from "../../../lib/inbound-mime";

export interface Env {
  VENDOR_INBOUND_SECRET: string;
  INBOUND_URL?: string;
}

export default {
  async email(message: { from: string; headers: Headers; raw: ReadableStream }, env: Env): Promise<void> {
    const raw = await new Response(message.raw).text();
    const parsed = parseInboundMime(raw);
    const sender = parsed.sender || message.from;
    const subject = parsed.subject || message.headers.get("subject") || "";
    const inboundUrl = env.INBOUND_URL || "https://www.banditwire.com/api/vendor-pricing/inbound";

    const response = await fetch(inboundUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Vendor-Inbound-Secret": env.VENDOR_INBOUND_SECRET,
      },
      body: JSON.stringify({
        sender,
        subject,
        text: parsed.text,
        attachments: parsed.attachments,
        headers: {
          from: message.headers.get("from") || sender,
          "auto-submitted": message.headers.get("auto-submitted") || "",
          "x-auto-response-suppress": message.headers.get("x-auto-response-suppress") || "",
          precedence: message.headers.get("precedence") || "",
        },
      }),
    });

    if (!response.ok) {
      const detail = await response.text();
      throw new Error(`Inbound pricing forward failed (${response.status}): ${detail}`);
    }
  },
};
