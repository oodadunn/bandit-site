import { NextRequest, NextResponse } from "next/server";
import { loadPublicBuyerRfq, savePublicBuyerRfq } from "@/lib/one-off-rfq";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function invalid() {
  return NextResponse.json({ ok: false, error: "This quote link is invalid or has expired." }, { status: 404 });
}

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const view = await loadPublicBuyerRfq(token);
  if (!view) return invalid();
  return NextResponse.json({ ok: true, rfq: view });
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await savePublicBuyerRfq(token, {
    buyer_name: body.buyer_name,
    buyer_company: body.buyer_company,
    buyer_email: body.buyer_email,
    notes: body.notes,
    lines: Array.isArray(body.lines) ? (body.lines as never[]) : [],
    submit: body.submit === true,
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, rfq: result.view });
}
