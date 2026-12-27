import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { previewVendorPriceSheet } from "@/lib/vendor-price-import";
import type { VendorPriceMapping } from "@/lib/vendor-price-sheet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readUpload(request: NextRequest): Promise<{
  vendorId: string;
  filename: string | null;
  content?: Buffer;
  mapping?: VendorPriceMapping | null;
  catalogWeightConfirmed?: Record<string, boolean>;
}> {
  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const vendorId = String(form.get("vendorId") || "");
    const file = form.get("file");
    const mappingRaw = form.get("mapping");
    const confirmedRaw = form.get("catalogWeightConfirmed");
    if (!(file instanceof File)) throw new Error("A .xlsx or .csv file is required.");
    const buf = Buffer.from(await file.arrayBuffer());
    return {
      vendorId,
      filename: file.name,
      content: buf,
      mapping: typeof mappingRaw === "string" && mappingRaw ? (JSON.parse(mappingRaw) as VendorPriceMapping) : null,
      catalogWeightConfirmed:
        typeof confirmedRaw === "string" && confirmedRaw ? (JSON.parse(confirmedRaw) as Record<string, boolean>) : undefined,
    };
  }
  const body = (await request.json().catch(() => ({}))) as {
    vendorId?: string;
    filename?: string;
    contentBase64?: string;
    mapping?: VendorPriceMapping | null;
    catalogWeightConfirmed?: Record<string, boolean>;
  };
  return {
    vendorId: body.vendorId || "",
    filename: body.filename ?? null,
    content: body.contentBase64 ? Buffer.from(body.contentBase64, "base64") : undefined,
    mapping: body.mapping ?? null,
    catalogWeightConfirmed: body.catalogWeightConfirmed,
  };
}

export async function POST(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const upload = await readUpload(request);
    if (!upload.vendorId) {
      return NextResponse.json({ ok: false, error: "Select a vendor before uploading." }, { status: 400 });
    }
    if (!upload.content) {
      return NextResponse.json({ ok: false, error: "A .xlsx or .csv file is required." }, { status: 400 });
    }
    const preview = await previewVendorPriceSheet(upload);
    return NextResponse.json({ ok: true, preview });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to preview the price sheet." },
      { status: 400 }
    );
  }
}
