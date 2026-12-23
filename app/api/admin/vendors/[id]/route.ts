import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getVendor, isVendorOnboardingStatus } from "@/lib/purchase-orders";
import { downloadVendorW9, signedVendorW9Url, updateVendorOnboarding, vendorApprovalGate } from "@/lib/vendor-onboarding";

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
  if (request.nextUrl.searchParams.get("w9") === "1") {
    const file = await downloadVendorW9(vendor);
    if (!file) return NextResponse.json({ ok: false, error: "No W-9 PDF is on file." }, { status: 404 });
    return new NextResponse(new Uint8Array(file.bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
      },
    });
  }
  return NextResponse.json({
    ok: true,
    vendor: { ...vendor, w9_signed_url: await signedVendorW9Url(vendor), approval: vendorApprovalGate(vendor) },
  });
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    w9_on_file?: boolean;
    mercury_ready?: boolean;
    onboarding_status?: string;
    name?: string;
    email?: string | null;
    contact_name?: string | null;
    payment_terms?: string;
    remit_email?: string | null;
    remittance_method?: string;
    remit_mailing_address?: string | null;
    notes?: string | null;
    active?: boolean;
  };
  if (body.onboarding_status && !isVendorOnboardingStatus(body.onboarding_status)) {
    return NextResponse.json({ ok: false, error: "Invalid onboarding status." }, { status: 400 });
  }
  try {
    const vendor = await updateVendorOnboarding(id, {
      ...body,
      onboarding_status: body.onboarding_status && isVendorOnboardingStatus(body.onboarding_status)
        ? body.onboarding_status
        : undefined,
    });
    return NextResponse.json({
      ok: true,
      vendor: { ...vendor, w9_signed_url: await signedVendorW9Url(vendor), approval: vendorApprovalGate(vendor) },
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to update vendor." },
      { status: 400 }
    );
  }
}
