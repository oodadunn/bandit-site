import { NextRequest, NextResponse } from "next/server";
import { getOpsOrderByToken, toCustomerSalesOrderView } from "@/lib/order-to-cash";
import { syncSalesOrderPaymentIntent } from "@/lib/sales-order-stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await getOpsOrderByToken(token);
  if (!order || !order.sales_order_number) {
    return NextResponse.json({ ok: false, error: "Sales Order not found." }, { status: 404 });
  }
  const body = (await request.json().catch(() => ({}))) as { paymentIntentId?: string };
  const paymentIntentId = (body.paymentIntentId || order.stripe_payment_intent_id || "").trim();
  if (!paymentIntentId) {
    return NextResponse.json({ ok: true, salesOrder: toCustomerSalesOrderView(order) });
  }
  try {
    const synced = await syncSalesOrderPaymentIntent(paymentIntentId);
    return NextResponse.json({ ok: true, salesOrder: toCustomerSalesOrderView(synced ?? order) });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to refresh payment status." },
      { status: 400 }
    );
  }
}
