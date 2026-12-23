import { NextRequest, NextResponse } from "next/server";
import { findVendorForAuthUser, getVendorPortalUser } from "@/lib/vendor-portal-auth";
import { submitVendorPortalTracking } from "@/lib/vendor-portal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const user = await getVendorPortalUser(token);
  if (!user?.email) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const vendor = await findVendorForAuthUser({ userId: user.id, email: user.email });
  if (!vendor) {
    return NextResponse.json({ ok: false, error: "No vendor portal is linked to this email." }, { status: 403 });
  }
  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await submitVendorPortalTracking(vendor, id, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, tracking: result.tracking });
}
