import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { commitVendorPriceSheet } from "@/lib/vendor-price-import";
import type { NormalizedVendorPriceRow, VendorPriceMapping } from "@/lib/vendor-price-sheet";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const contentType = request.headers.get("content-type") || "";
    let vendorId = "";
    let filename: string | null = null;
    let content: Buffer | undefined;
    let mapping: VendorPriceMapping | null = null;
    let reviewedRows: Array<Partial<NormalizedVendorPriceRow> & { id: string }> | undefined;
    let catalogWeightConfirmed: Record<string, boolean> | undefined;
    let effectiveDate: string | null = null;
    let expiresAt: string | null = null;
    let notes: string | null = null;
    let saveMapping = false;

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      vendorId = String(form.get("vendorId") || "");
      const file = form.get("file");
      if (file instanceof File) {
        filename = file.name;
        content = Buffer.from(await file.arrayBuffer());
      }
      const mappingRaw = form.get("mapping");
      mapping = typeof mappingRaw === "string" && mappingRaw ? (JSON.parse(mappingRaw) as VendorPriceMapping) : null;
      const reviewedRaw = form.get("reviewedRows");
      reviewedRows =
        typeof reviewedRaw === "string" && reviewedRaw
          ? (JSON.parse(reviewedRaw) as Array<Partial<NormalizedVendorPriceRow> & { id: string }>)
          : undefined;
      const confirmedRaw = form.get("catalogWeightConfirmed");
      catalogWeightConfirmed =
        typeof confirmedRaw === "string" && confirmedRaw ? (JSON.parse(confirmedRaw) as Record<string, boolean>) : undefined;
      effectiveDate = String(form.get("effectiveDate") || "") || null;
      expiresAt = String(form.get("expiresAt") || "") || null;
      notes = String(form.get("notes") || "") || null;
      saveMapping = String(form.get("saveMapping") || "") === "true";
    } else {
      const body = (await request.json().catch(() => ({}))) as {
        vendorId?: string;
        filename?: string;
        contentBase64?: string;
        mapping?: VendorPriceMapping;
        reviewedRows?: Array<Partial<NormalizedVendorPriceRow> & { id: string }>;
        catalogWeightConfirmed?: Record<string, boolean>;
        effectiveDate?: string | null;
        expiresAt?: string | null;
        notes?: string | null;
        saveMapping?: boolean;
      };
      vendorId = body.vendorId || "";
      filename = body.filename ?? null;
      content = body.contentBase64 ? Buffer.from(body.contentBase64, "base64") : undefined;
      mapping = body.mapping ?? null;
      reviewedRows = body.reviewedRows;
      catalogWeightConfirmed = body.catalogWeightConfirmed;
      effectiveDate = body.effectiveDate ?? null;
      expiresAt = body.expiresAt ?? null;
      notes = body.notes ?? null;
      saveMapping = Boolean(body.saveMapping);
    }

    if (!vendorId) return NextResponse.json({ ok: false, error: "Select a vendor before saving." }, { status: 400 });
    if (!content) return NextResponse.json({ ok: false, error: "A .xlsx or .csv file is required." }, { status: 400 });
    if (!mapping) return NextResponse.json({ ok: false, error: "Column mapping is required." }, { status: 400 });

    const saved = await commitVendorPriceSheet({
      vendorId,
      filename,
      content,
      mapping,
      reviewedRows,
      catalogWeightConfirmed,
      effectiveDate,
      expiresAt,
      notes,
      saveMapping,
      status: "active",
    });
    return NextResponse.json({ ok: true, ...saved });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to save vendor costs." },
      { status: 400 }
    );
  }
}
