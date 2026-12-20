import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { adminQueuePayload } from "@/lib/vendor-pricing";
import { listVendorProfiles } from "@/lib/vendor-pricing-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const [items, vendors] = await Promise.all([adminQueuePayload(), listVendorProfiles()]);
  return NextResponse.json({
    ok: true,
    items,
    vendors: vendors.map((v) => ({
      id: v.id,
      name: v.vendor_name,
      contactName: v.contact_name,
      emails: v.allowed_emails,
    })),
  });
}
