import { NextRequest, NextResponse } from "next/server";
import { loadPublicVendorRfq, submitPublicVendorRfqQuote } from "@/lib/vendor-rfq-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const view = await loadPublicVendorRfq(token);
  if (!view) {
    return NextResponse.json({ ok: false, error: "This quote link is invalid or has expired." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, quote: view });
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await submitPublicVendorRfqQuote(token, {
    freight_cost: body.freight_cost,
    lead_time: body.lead_time,
    origin_warehouse: body.origin_warehouse,
    notes: body.notes,
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, quote: result.view });
}
