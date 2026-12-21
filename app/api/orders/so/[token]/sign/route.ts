import { NextRequest, NextResponse } from "next/server";
import { signSalesOrder, toCustomerSalesOrderView } from "@/lib/order-to-cash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function clientIp(request: NextRequest): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || null;
  return request.headers.get("x-real-ip");
}

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    title?: string;
    agreed?: boolean;
  };
  try {
    const order = await signSalesOrder(token, {
      name: body.name || "",
      title: body.title || "",
      agreed: Boolean(body.agreed),
      ip: clientIp(request),
    });
    return NextResponse.json({ ok: true, salesOrder: toCustomerSalesOrderView(order) });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to sign Sales Order." },
      { status: 400 }
    );
  }
}
