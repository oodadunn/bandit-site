/**
 * RFC 822 / MIME helpers for vendor pricing email.
 * Used by the Cloudflare email router and the inbound API so folded
 * Outlook headers, RFC 2047 subjects, and spreadsheet attachments survive.
 */

export type InboundMimeAttachment = {
  filename: string;
  contentType: string;
  contentBase64: string;
};

export type ParsedInboundMime = {
  sender: string;
  subject: string;
  text: string;
  attachments: InboundMimeAttachment[];
};

const SPREADSHEET_EXT = /\.(xlsx|xls|csv)$/i;
const INLINE_IMAGE_NAME = /^(?:~WRD.*|image\d*)\.(?:png|jpe?g|gif|bmp|webp)$/i;

export function unfoldRfc822Headers(headers: string): string {
  return headers.replace(/\r?\n[ \t]+/g, " ");
}

export function headerValue(headers: string, name: string): string {
  const unfolded = unfoldRfc822Headers(headers);
  const match = unfolded.match(new RegExp(`^${escapeRegExp(name)}:\\s*(.*)$`, "im"));
  return match ? match[1].trim() : "";
}

export function decodeRfc2047(value: string): string {
  if (!value) return "";
  const joined = value.replace(/\?=\s+=\?/g, "?==?");
  return joined.replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_all, charset: string, encoding: string, data: string) => {
    try {
      const bytes =
        encoding.toUpperCase() === "B" ? base64ToBytes(data) : quotedPrintableToBytes(data.replace(/_/g, " "));
      return decodeBytes(bytes, charset);
    } catch {
      return data;
    }
  });
}

export function extractEmailAddress(fromHeader: string): string {
  const angle = fromHeader.match(/<([^>]+)>/);
  return (angle?.[1] || fromHeader).trim().toLowerCase();
}

export function looksLikeRawMime(text: string | null | undefined): boolean {
  if (!text) return false;
  const trimmed = text.trimStart();
  if (/^--\S+/.test(trimmed)) return true;
  if (/Content-Transfer-Encoding:\s*base64/i.test(text)) return true;
  if (/^MIME-Version:/im.test(text) && /Content-Type:/im.test(text)) return true;
  if (/^Content-Type:\s*multipart\//im.test(text)) return true;
  return false;
}

export function isSpreadsheetAttachment(filename?: string | null, contentType?: string | null): boolean {
  const name = filename || "";
  const type = (contentType || "").toLowerCase();
  if (SPREADSHEET_EXT.test(name)) return true;
  return /spreadsheet|excel|csv|officedocument\.spreadsheetml/.test(type);
}

export function isInlineSignatureImage(input: {
  filename?: string | null;
  contentType?: string | null;
  disposition?: string | null;
  contentId?: string | null;
}): boolean {
  const filename = (input.filename || "").trim();
  const type = (input.contentType || "").toLowerCase();
  const disposition = (input.disposition || "").toLowerCase();
  if (INLINE_IMAGE_NAME.test(filename)) return true;
  if (!type.startsWith("image/")) return false;
  if (disposition.includes("inline") || Boolean(input.contentId) || !filename) return true;
  return INLINE_IMAGE_NAME.test(filename) || /^image/i.test(filename);
}

export function parseInboundMime(raw: string): ParsedInboundMime {
  const parsed = parseMimeEntity(raw);
  return {
    sender: parsed.sender,
    subject: parsed.subject,
    text: parsed.text,
    attachments: parsed.attachments,
  };
}

type MimeEntity = {
  sender: string;
  subject: string;
  text: string;
  attachments: InboundMimeAttachment[];
};

function parseMimeEntity(raw: string): MimeEntity {
  const { headers, body } = splitHeaderBody(raw);
  const sender = extractEmailAddress(decodeRfc2047(headerValue(headers, "From")));
  const subject = decodeRfc2047(headerValue(headers, "Subject"));
  const contentType = headerValue(headers, "Content-Type") || "text/plain";
  const encoding = headerValue(headers, "Content-Transfer-Encoding");
  const boundary = contentType.match(/boundary\s*=\s*"?([^";\s]+)"?/i)?.[1];

  if (!boundary) {
    const filename = filenameFromHeaders(headers, contentType);
    if (filename && isSpreadsheetAttachment(filename, contentType)) {
      return {
        sender,
        subject,
        text: "",
        attachments: [
          {
            filename,
            contentType: contentType.split(";")[0].trim(),
            contentBase64: partToBase64(body, encoding),
          },
        ],
      };
    }
    return {
      sender,
      subject,
      text: decodeTextPart(body, encoding, contentType),
      attachments: [],
    };
  }

  const attachments: InboundMimeAttachment[] = [];
  let text = "";
  const parts = splitMultipart(body, boundary);
  for (const part of parts) {
    const parsedPart = parseMimePart(part);
    if (!text && parsedPart.text) text = parsedPart.text;
    attachments.push(...parsedPart.attachments);
  }
  return { sender, subject, text, attachments };
}

function parseMimePart(part: string): { text: string; attachments: InboundMimeAttachment[] } {
  const { headers, body } = splitHeaderBody(part);
  const contentType = headerValue(headers, "Content-Type") || "text/plain";
  const encoding = headerValue(headers, "Content-Transfer-Encoding");
  const disposition = headerValue(headers, "Content-Disposition");
  const contentId = headerValue(headers, "Content-ID");
  const filename = filenameFromHeaders(headers, contentType);

  if (/multipart\//i.test(contentType)) {
    const nested = parseMimeEntity(`${headers}\r\n\r\n${body}`);
    return { text: nested.text, attachments: nested.attachments };
  }

  if (
    isInlineSignatureImage({
      filename,
      contentType,
      disposition,
      contentId,
    })
  ) {
    return { text: "", attachments: [] };
  }

  if (filename && isSpreadsheetAttachment(filename, contentType)) {
    return {
      text: "",
      attachments: [
        {
          filename,
          contentType: contentType.split(";")[0].trim() || "application/octet-stream",
          contentBase64: partToBase64(body, encoding),
        },
      ],
    };
  }

  if (/csv|excel|spreadsheet|octet-stream/i.test(contentType) && filename) {
    return {
      text: "",
      attachments: [
        {
          filename,
          contentType: contentType.split(";")[0].trim(),
          contentBase64: partToBase64(body, encoding),
        },
      ],
    };
  }

  if (/text\/plain/i.test(contentType)) {
    return { text: decodeTextPart(body, encoding, contentType), attachments: [] };
  }
  if (/text\/html/i.test(contentType)) {
    return { text: decodeTextPart(body, encoding, contentType).replace(/<[^>]+>/g, " "), attachments: [] };
  }
  return { text: "", attachments: [] };
}

function splitHeaderBody(raw: string): { headers: string; body: string } {
  const match = raw.match(/\r?\n\r?\n/);
  if (!match || match.index == null) {
    return { headers: unfoldRfc822Headers(raw), body: "" };
  }
  return {
    headers: unfoldRfc822Headers(raw.slice(0, match.index)),
    body: raw.slice(match.index + match[0].length),
  };
}

function splitMultipart(body: string, boundary: string): string[] {
  const token = `--${boundary}`;
  const parts: string[] = [];
  const chunks = body.split(token);
  for (const chunk of chunks) {
    if (!chunk || chunk.startsWith("--")) continue;
    parts.push(chunk.replace(/^\r?\n/, "").replace(/\r?\n$/, ""));
  }
  return parts;
}

function filenameFromHeaders(headers: string, contentType: string): string {
  const disposition = headerValue(headers, "Content-Disposition");
  const fromDisposition =
    disposition.match(/filename\*\s*=\s*([^;]+)/i)?.[1] || disposition.match(/filename\s*=\s*"?([^";]+)"?/i)?.[1] || "";
  const fromType = contentType.match(/name\s*=\s*"?([^";]+)"?/i)?.[1] || "";
  return decodeRfc2047((fromDisposition || fromType).replace(/^UTF-8''/i, "").trim());
}

function decodeQuotedPrintable(input: string): string {
  return decodeBytes(quotedPrintableToBytes(input), "utf-8");
}

function quotedPrintableToBytes(input: string): Uint8Array {
  const cleaned = input.replace(/=\r?\n/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    if (cleaned[i] === "=" && /[A-Fa-f0-9]{2}/.test(cleaned.slice(i + 1, i + 3))) {
      bytes.push(parseInt(cleaned.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(cleaned.charCodeAt(i) & 0xff);
    }
  }
  return Uint8Array.from(bytes);
}

function decodeTextPart(body: string, encoding: string, contentType: string): string {
  const charset = contentType.match(/charset\s*=\s*"?([^";\s]+)"?/i)?.[1] || "utf-8";
  const enc = encoding.toLowerCase();
  if (enc.includes("base64")) return decodeBytes(base64ToBytes(body), charset);
  if (enc.includes("quoted-printable")) return decodeQuotedPrintable(body);
  return body;
}

function partToBase64(body: string, encoding: string): string {
  const enc = encoding.toLowerCase();
  if (enc.includes("base64")) return body.replace(/\s+/g, "");
  const text = enc.includes("quoted-printable") ? decodeQuotedPrintable(body) : body;
  return bytesToBase64(utf8Bytes(text));
}

function decodeBytes(bytes: Uint8Array, charset: string): string {
  try {
    return new TextDecoder(charset || "utf-8").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function utf8Bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function base64ToBytes(input: string): Uint8Array {
  const cleaned = input.replace(/\s+/g, "");
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
