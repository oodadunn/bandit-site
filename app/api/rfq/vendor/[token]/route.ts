import { NextRequest, NextResponse } from "next/server";
import { loadPublicVendorRfq, stripBuyerFields, submitPublicVendorRfq } from "@/lib/one-off-rfq";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function invalid() {
  return NextResponse.json({ ok: false, error: "This quote link is invalid or has expired." }, { status: 404 });
}

function publicJson(payload: Record<string, unknown>, status = 200) {
  return NextResponse.json(stripBuyerFields(payload), { status });
}

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const view = await loadPublicVendorRfq(token);
  if (!view) return invalid();
  return publicJson({ ok: true, rfq: view });
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await submitPublicVendorRfq(token, {
    lines: Array.isArray(body.lines) ? (body.lines as Array<Record<string, unknown>>) : [],
  });
  if (!result.ok) {
    return publicJson({ ok: false, error: result.error }, result.status);
  }
  return publicJson({ ok: true, rfq: result.view });
}
