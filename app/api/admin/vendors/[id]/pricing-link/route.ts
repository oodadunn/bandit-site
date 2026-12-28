import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getVendor } from "@/lib/purchase-orders";
import {
  adminMagicLinkSummary,
  generateVendorPricingMagicLink,
  reviewVendorPricingMagicSubmission,
} from "@/lib/vendor-pricing-magic-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const vendor = await getVendor(id);
  if (!vendor) return NextResponse.json({ ok: false, error: "Vendor not found." }, { status: 404 });
  return NextResponse.json({ ok: true, pricing_magic_link: await adminMagicLinkSummary(vendor) });
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const vendor = await getVendor(id);
  if (!vendor) return NextResponse.json({ ok: false, error: "Vendor not found." }, { status: 404 });
  const body = (await request.json().catch(() => ({}))) as {
    action?: string;
    priority_note?: string;
    expires_in_days?: number;
    submission_id?: string;
    decision?: "approve" | "reject";
    update_warehouse_zips?: boolean;
    promote_packaging?: boolean;
  };

  try {
    if (body.action === "review") {
      if (!body.submission_id || (body.decision !== "approve" && body.decision !== "reject")) {
        return NextResponse.json({ ok: false, error: "submission_id and decision are required." }, { status: 400 });
      }
      const reviewed = await reviewVendorPricingMagicSubmission({
        vendorId: vendor.id,
        submissionId: body.submission_id,
        decision: body.decision,
        updateWarehouseZips: body.update_warehouse_zips,
        promotePackaging: body.promote_packaging,
      });
      return NextResponse.json({
        ok: true,
        submission_id: reviewed.submission.id,
        status: reviewed.submission.status,
        promoted_specs: reviewed.promotedSpecs,
        pricing_magic_link: await adminMagicLinkSummary((await getVendor(vendor.id)) ?? vendor),
      });
    }

    const generated = await generateVendorPricingMagicLink({
      vendorId: vendor.id,
      priorityNote: body.priority_note,
      expiresInDays: body.expires_in_days,
    });
    return NextResponse.json({
      ok: true,
      url: generated.url,
      token: generated.link.token,
      pricing_magic_link: generated.summary,
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to update the pricing magic link." },
      { status: 400 }
    );
  }
}
