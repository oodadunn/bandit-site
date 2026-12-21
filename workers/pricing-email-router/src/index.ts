/**
 * Cloudflare Email Worker for pricing@banditwire.com
 *
 * Extracts sender, subject, text, and CSV/XLSX attachments, then forwards
 * them to POST /api/vendor-pricing/inbound with VENDOR_INBOUND_SECRET.
 */

export interface Env {
  VENDOR_INBOUND_SECRET: string;
  INBOUND_URL?: string;
}

type ParsedMail = {
  sender: string;
  subject: string;
  text: string;
  attachments: { filename: string; contentType: string; contentBase64: string }[];
};

function decodeQuotedPrintable(input: string): string {
  return input
    .replace(/=\r?\n/g, "")
    .replace(/=([A-Fa-f0-9]{2})/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
}

function decodePart(body: string, encoding: string): string {
  const enc = encoding.toLowerCase();
  if (enc.includes("base64")) return body.replace(/\s+/g, "");
  if (enc.includes("quoted-printable")) return decodeQuotedPrintable(body);
  return body;
}

function headerValue(headers: string, name: string): string {
  const match = headers.match(new RegExp(`^${name}:\\s*([\\s\\S]*?)(?=\\n\\S|$)`, "im"));
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

function extractEmail(fromHeader: string): string {
  const angle = fromHeader.match(/<([^>]+)>/);
  return (angle?.[1] || fromHeader).trim().toLowerCase();
}

function parseMime(raw: string): ParsedMail {
  const split = raw.split(/\r?\n\r?\n/);
  const headerBlock = split.shift() || "";
  const body = split.join("\n\n");
  const subject = headerValue(headerBlock, "Subject");
  const sender = extractEmail(headerValue(headerBlock, "From"));
  const contentType = headerValue(headerBlock, "Content-Type");
  const boundary = contentType.match(/boundary="?([^";]+)"?/i)?.[1];

  const attachments: ParsedMail["attachments"] = [];
  let text = "";

  if (!boundary) {
    text = decodePart(body, headerValue(headerBlock, "Content-Transfer-Encoding"));
    return { sender, subject, text, attachments };
  }

  const parts = body.split(`--${boundary}`);
  for (const part of parts) {
    if (!part || part.startsWith("--")) continue;
    const partSplit = part.split(/\r?\n\r?\n/);
    const partHeaders = partSplit.shift() || "";
    const partBody = partSplit.join("\n\n").replace(/\r?\n$/, "");
    const partType = headerValue(partHeaders, "Content-Type") || "text/plain";
    const encoding = headerValue(partHeaders, "Content-Transfer-Encoding");
    const disposition = headerValue(partHeaders, "Content-Disposition");
    const filename =
      disposition.match(/filename="?([^";]+)"?/i)?.[1] ||
      partType.match(/name="?([^";]+)"?/i)?.[1] ||
      "";

    if (filename || /csv|excel|spreadsheet|octet-stream/i.test(partType)) {
      const contentBase64 = encoding.toLowerCase().includes("base64")
        ? partBody.replace(/\s+/g, "")
        : btoa(unescape(encodeURIComponent(decodePart(partBody, encoding))));
      attachments.push({
        filename: filename || "attachment.bin",
        contentType: partType.split(";")[0].trim(),
        contentBase64,
      });
      continue;
    }

    if (/multipart\//i.test(partType)) {
      const nested = parseMime(`${partHeaders}\n\n${partBody}`);
      if (!text && nested.text) text = nested.text;
      attachments.push(...nested.attachments);
      continue;
    }

    if (/text\/plain/i.test(partType) && !text) {
      text = decodePart(partBody, encoding);
    } else if (/text\/html/i.test(partType) && !text) {
      text = decodePart(partBody, encoding).replace(/<[^>]+>/g, " ");
    }
  }

  return { sender, subject, text, attachments };
}

export default {
  async email(message: { from: string; headers: Headers; raw: ReadableStream }, env: Env): Promise<void> {
    const raw = await new Response(message.raw).text();
    const parsed = parseMime(raw);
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
