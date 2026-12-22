import { NextRequest, NextResponse } from "next/server";
import { getOpsOrderByToken, toCustomerSalesOrderView } from "@/lib/order-to-cash";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await getOpsOrderByToken(token);
  if (!order || !order.sales_order_number) {
    return NextResponse.json({ ok: false, error: "Sales Order not found." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, salesOrder: toCustomerSalesOrderView(order) });
}
