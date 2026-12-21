import { NextRequest, NextResponse } from "next/server";
import { submitWireQuote, type WireQuoteBody } from "@/lib/wire-quote";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as WireQuoteBody;
    const result = await submitWireQuote(request, body, {
      requireFullAddress: false,
      requireReceiving: true,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, order_id: result.order_id, created_at: result.created_at });
  } catch (error) {
    console.error("quote request failed", error);
    return NextResponse.json({ error: "Invalid quote request." }, { status: 400 });
  }
}
