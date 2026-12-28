import { NextRequest, NextResponse } from "next/server";
import {
  loadPublicVendorPricing,
  submitPublicVendorPricing,
  vendorPricingContact,
} from "@/lib/vendor-pricing-magic-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function invalid() {
  return NextResponse.json(
    {
      ok: false,
      error: "This pricing link is invalid or has expired.",
      contact: vendorPricingContact(),
    },
    { status: 404 }
  );
}

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const view = await loadPublicVendorPricing(token);
  if (!view) return invalid();
  return NextResponse.json({ ok: true, pricing: view });
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file");
    let fileBytes: Buffer | null = null;
    let filename: string | null = null;
    let fileType: string | null = null;
    if (file && typeof file !== "string") {
      filename = file.name;
      fileType = file.type;
      fileBytes = Buffer.from(await file.arrayBuffer());
    }
    const parseJson = (key: string) => {
      const raw = form.get(key);
      if (typeof raw !== "string" || !raw.trim()) return undefined;
      try {
        return JSON.parse(raw);
      } catch {
        return raw;
      }
    };
    const result = await submitPublicVendorPricing(token, {
      warehouse_zips: form.get("warehouse_zips"),
      lead_time_days: form.get("lead_time_days"),
      effective_date: form.get("effective_date"),
      pricing_notes: form.get("pricing_notes"),
      confirm_on_file: String(form.get("confirm_on_file") || "") === "true",
      adjustment_note: form.get("adjustment_note"),
      missing_lines: parseJson("missing_lines"),
      extra_lines: parseJson("extra_lines"),
      on_file_lines: parseJson("on_file_lines"),
      packaging_specs: parseJson("packaging_specs"),
      filename,
      contentType: fileType,
      fileBytes,
    });
    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error, contact: vendorPricingContact() },
        { status: result.status }
      );
    }
    return NextResponse.json({ ok: true, pricing: result.view });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await submitPublicVendorPricing(token, {
    warehouse_zips: body.warehouse_zips,
    lead_time_days: body.lead_time_days,
    effective_date: body.effective_date,
    pricing_notes: body.pricing_notes,
    confirm_on_file: body.confirm_on_file,
    adjustment_note: body.adjustment_note,
    missing_lines: body.missing_lines,
    extra_lines: body.extra_lines,
    on_file_lines: body.on_file_lines,
    packaging_specs: body.packaging_specs,
  });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, error: result.error, contact: vendorPricingContact() },
      { status: result.status }
    );
  }
  return NextResponse.json({ ok: true, pricing: result.view });
}
