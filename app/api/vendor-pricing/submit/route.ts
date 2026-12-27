import { NextRequest, NextResponse } from "next/server";
import { ingestVendorPortalSubmission, publicSubmissionAck } from "@/lib/vendor-pricing";
import { getVendorProfile } from "@/lib/vendor-pricing-store";
import { verifyVendorMagicToken } from "@/lib/vendor-pricing-tokens";
import type { AttachmentInput } from "@/lib/vendor-pricing-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function num(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") || "";
  let token = "";
  let fullPalletPerLb: number | null = null;
  let underPalletPerLb: number | null = null;
  let stumpPerSpool: number | null = null;
  let boxPer100lb: number | null = null;
  let effectiveDate: string | null = null;
  let notes: string | null = null;
  const attachments: AttachmentInput[] = [];

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    token = String(form.get("token") || "");
    fullPalletPerLb = num(form.get("fullPalletPerLb"));
    underPalletPerLb = num(form.get("underPalletPerLb"));
    stumpPerSpool = num(form.get("stumpPerSpool"));
    boxPer100lb = num(form.get("boxPer100lb"));
    effectiveDate = String(form.get("effectiveDate") || "") || null;
    notes = String(form.get("notes") || "") || null;
    const file = form.get("file");
    if (file && typeof file !== "string") {
      attachments.push({
        filename: file.name,
        contentType: file.type,
        content: Buffer.from(await file.arrayBuffer()),
      });
    }
  } else {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    token = String(body.token || "");
    fullPalletPerLb = num(body.fullPalletPerLb);
    underPalletPerLb = num(body.underPalletPerLb);
    stumpPerSpool = num(body.stumpPerSpool);
    boxPer100lb = num(body.boxPer100lb);
    effectiveDate = typeof body.effectiveDate === "string" ? body.effectiveDate : null;
    notes = typeof body.notes === "string" ? body.notes : null;
    if (typeof body.fileBase64 === "string") {
      attachments.push({
        filename: typeof body.filename === "string" ? body.filename : "rates.csv",
        contentType: typeof body.contentType === "string" ? body.contentType : "text/csv",
        contentBase64: body.fileBase64,
      });
    }
  }

  const verified = verifyVendorMagicToken(token);
  if (!verified.ok) {
    return NextResponse.json({ ok: false, error: verified.error }, { status: 401 });
  }
  const vendor = await getVendorProfile(verified.payload.vendorId);
  if (!vendor || !vendor.active) {
    return NextResponse.json({ ok: false, error: "Vendor link is no longer active." }, { status: 403 });
  }

  if (
    fullPalletPerLb == null &&
    underPalletPerLb == null &&
    stumpPerSpool == null &&
    boxPer100lb == null &&
    attachments.length === 0
  ) {
    return NextResponse.json(
      { ok: false, error: "Enter at least one rate or upload a CSV or Excel rate sheet." },
      { status: 400 }
    );
  }

  const submission = await ingestVendorPortalSubmission({
    vendor,
    senderEmail: verified.payload.email,
    fullPalletPerLb,
    underPalletPerLb,
    stumpPerSpool,
    boxPer100lb,
    effectiveDate,
    notes,
    attachments,
  });

  return NextResponse.json(publicSubmissionAck(submission));
}
