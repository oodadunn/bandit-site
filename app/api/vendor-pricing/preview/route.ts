import { NextRequest, NextResponse } from "next/server";
import { parseVendorAttachment } from "@/lib/vendor-pricing-parser";
import { verifyVendorMagicToken } from "@/lib/vendor-pricing-tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const token = String(form.get("token") || "");
  const verified = verifyVendorMagicToken(token);
  if (!verified.ok) {
    return NextResponse.json({ ok: false, error: verified.error }, { status: 401 });
  }
  const file = form.get("file");
  if (!file || typeof file === "string") {
    return NextResponse.json({ ok: false, error: "Rate sheet required." }, { status: 400 });
  }
  try {
    const parsed = parseVendorAttachment({
      filename: file.name,
      contentType: file.type,
      content: Buffer.from(await file.arrayBuffer()),
    });
    return NextResponse.json({
      ok: true,
      preview: {
        fullPalletPerLb: parsed.fullPalletPerLb,
        underPalletPerLb: parsed.underPalletPerLb,
        stumpPerSpool: parsed.stumpPerSpool,
        boxPer100lb: parsed.boxPer100lb,
        effectiveDate: parsed.effectiveDate,
        skuCount: Object.keys(parsed.skuOverrides).length,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to parse rate sheet." },
      { status: 400 }
    );
  }
}
