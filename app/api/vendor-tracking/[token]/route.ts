import { NextRequest, NextResponse } from "next/server";
import { loadPublicVendorTracking, submitPublicVendorTracking } from "@/lib/vendor-tracking-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const tracking = await loadPublicVendorTracking(token);
  if (!tracking) {
    return NextResponse.json({ ok: false, error: "This tracking link is invalid or has expired." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, tracking });
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await submitPublicVendorTracking(token, body);
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, tracking: result.view });
}
