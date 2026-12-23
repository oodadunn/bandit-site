import { NextRequest, NextResponse } from "next/server";
import { sendVendorPortalMagicLink } from "@/lib/vendor-portal-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { email?: string };
  const result = await sendVendorPortalMagicLink(body.email || "");
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
