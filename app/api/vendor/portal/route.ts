import { NextRequest, NextResponse } from "next/server";
import { findVendorForAuthUser, getVendorPortalUser } from "@/lib/vendor-portal-auth";
import { loadVendorPortalView } from "@/lib/vendor-portal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const user = await getVendorPortalUser(token);
  if (!user?.email) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const vendor = await findVendorForAuthUser({ userId: user.id, email: user.email });
  if (!vendor) {
    return NextResponse.json({ ok: false, error: "No vendor portal is linked to this email." }, { status: 403 });
  }
  if (!vendor.auth_user_id) {
    const { ensureVendorPortalAccount } = await import("@/lib/vendor-portal-auth");
    await ensureVendorPortalAccount(vendor).catch((error) => console.error("vendor portal link failed", error));
  }
  const portal = await loadVendorPortalView(vendor);
  return NextResponse.json({ ok: true, portal });
}
