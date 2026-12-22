import { NextRequest, NextResponse } from "next/server";
import { salesOrderCheckoutContext } from "@/lib/sales-order-accept";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const checkout = await salesOrderCheckoutContext(token);
  if (!checkout) {
    return NextResponse.json({ ok: false, error: "Sales Order not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, ...checkout });
}
