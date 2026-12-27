import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { adminVendorCostPayload } from "@/lib/vendor-price-import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const vendorId = request.nextUrl.searchParams.get("vendorId") || undefined;
    const payload = await adminVendorCostPayload(vendorId);
    return NextResponse.json({ ok: true, ...payload });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to load vendor costs." },
      { status: 500 }
    );
  }
}
