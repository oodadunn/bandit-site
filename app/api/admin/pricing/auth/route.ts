import { NextRequest, NextResponse } from "next/server";
import { ADMIN_PRICING_COOKIE } from "@/lib/admin-pricing-auth";
import { adminPricingConfigured, createAdminPricingToken, verifyAdminPricingToken } from "@/lib/vendor-pricing-tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!adminPricingConfigured()) {
    return NextResponse.json({ ok: false, error: "Admin pricing is not configured." }, { status: 503 });
  }
  const body = (await request.json().catch(() => ({}))) as { password?: string; token?: string };
  const candidate = body.token || body.password || "";
  const verified = verifyAdminPricingToken(candidate);
  if (!verified.ok) {
    return NextResponse.json({ ok: false, error: "Invalid admin credentials." }, { status: 401 });
  }
  const session = createAdminPricingToken({
    submissionId: verified.payload.submissionId,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 12,
  });
  if (!session) {
    return NextResponse.json({ ok: false, error: "Unable to create admin session." }, { status: 503 });
  }
  const response = NextResponse.json({ ok: true });
  response.cookies.set(ADMIN_PRICING_COOKIE, session, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 12,
  });
  return response;
}

export async function GET(request: NextRequest) {
  const cookie = request.cookies.get(ADMIN_PRICING_COOKIE)?.value;
  const verified = verifyAdminPricingToken(cookie);
  return NextResponse.json({ ok: verified.ok, configured: adminPricingConfigured() });
}
