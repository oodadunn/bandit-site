import { NextRequest, NextResponse } from "next/server";
import { listWireQuotesForUser, submitWireQuote, type WireQuoteBody } from "@/lib/wire-quote";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as WireQuoteBody;
    const result = await submitWireQuote(request, body, {
      requireFullAddress: true,
      requireReceiving: false,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, order_id: result.order_id, created_at: result.created_at });
  } catch (error) {
    console.error("wire quote request failed", error);
    return NextResponse.json({ error: "Invalid quote request." }, { status: 400 });
  }
}

export async function GET(request: NextRequest) {
  const result = await listWireQuotesForUser(request);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ orders: result.orders });
}
