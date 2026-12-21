import { NextRequest, NextResponse } from "next/server";
import { ingestInboundEmail } from "@/lib/vendor-pricing";
import { verifyInboundSecret } from "@/lib/vendor-pricing-tokens";
import type { AttachmentInput } from "@/lib/vendor-pricing-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function inboundSecretFrom(request: NextRequest): string | null {
  return (
    request.headers.get("x-vendor-inbound-secret") ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    null
  );
}

async function attachmentsFromForm(form: FormData): Promise<AttachmentInput[]> {
  const attachments: AttachmentInput[] = [];
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") continue;
    if (!key.toLowerCase().includes("attach") && key !== "file" && key !== "files") continue;
    const buf = Buffer.from(await value.arrayBuffer());
    attachments.push({
      filename: value.name,
      contentType: value.type,
      content: buf,
    });
  }
  return attachments;
}

export async function POST(request: NextRequest) {
  if (!process.env.VENDOR_INBOUND_SECRET?.trim()) {
    return NextResponse.json({ ok: false, error: "Inbound pricing is not configured." }, { status: 503 });
  }
  if (!verifyInboundSecret(inboundSecretFrom(request))) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }

  const contentType = request.headers.get("content-type") || "";
  let senderEmail = "";
  let subject = "";
  let text = "";
  let attachments: AttachmentInput[] = [];
  let headers: Record<string, string> = {};
  let skipVendorReply = false;

  try {
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      senderEmail = String(form.get("sender") || form.get("from") || form.get("sender_email") || "");
      subject = String(form.get("subject") || "");
      text = String(form.get("text") || form.get("body") || "");
      attachments = await attachmentsFromForm(form);
      headers = {
        "auto-submitted": String(form.get("auto-submitted") || form.get("autoSubmitted") || ""),
        "x-auto-response-suppress": String(form.get("x-auto-response-suppress") || form.get("autoResponseSuppress") || ""),
        precedence: String(form.get("precedence") || ""),
        from: String(form.get("from") || senderEmail),
      };
      skipVendorReply = String(form.get("skipVendorReply") || "") === "true";
    } else {
      const body = (await request.json().catch(() => ({}))) as {
        sender?: string;
        from?: string;
        sender_email?: string;
        subject?: string;
        text?: string;
        body?: string;
        headers?: Record<string, string>;
        skipVendorReply?: boolean;
        attachments?: { filename?: string; contentType?: string; contentBase64?: string; content?: string }[];
      };
      senderEmail = body.sender || body.from || body.sender_email || "";
      subject = body.subject || "";
      text = body.text || body.body || "";
      headers = body.headers ?? {};
      skipVendorReply = body.skipVendorReply === true;
      attachments = (body.attachments ?? []).map((item) => ({
        filename: item.filename,
        contentType: item.contentType,
        contentBase64: item.contentBase64 || item.content,
      }));
    }
  } catch {
    return NextResponse.json({ ok: false, error: "Unable to read inbound payload." }, { status: 400 });
  }

  if (!senderEmail.includes("@")) {
    return NextResponse.json({ ok: false, error: "Sender email required." }, { status: 400 });
  }

  const result = await ingestInboundEmail({ senderEmail, subject, text, attachments, headers, skipVendorReply });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({
    ok: true,
    id: result.submission.id,
    ids: result.submissions.map((submission) => submission.id),
    status: result.submission.status,
  });
}
