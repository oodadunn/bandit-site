import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { getVendorPriceMapping, listPricingVendors } from "@/lib/vendor-sku-prices-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const vendorId = request.nextUrl.searchParams.get("vendorId");
    const vendors = await listPricingVendors();
    const mapping = vendorId ? await getVendorPriceMapping(vendorId) : null;
    return NextResponse.json({ ok: true, vendors, mapping });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to load vendor mappings." },
      { status: 500 }
    );
  }
}
