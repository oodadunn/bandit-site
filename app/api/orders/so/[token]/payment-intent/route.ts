import { NextRequest, NextResponse } from "next/server";
import { getOpsOrderByToken, salesOrderPaymentRequired, toCustomerSalesOrderView } from "@/lib/order-to-cash";
import { createSalesOrderPaymentIntent } from "@/lib/sales-order-stripe";
import { getStripePublishableKey, isStripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_request: NextRequest, context: { params: Promise<{ token: string }> }) {
  const { token } = await context.params;
  const order = await getOpsOrderByToken(token);
  if (!order || !order.sales_order_number) {
    return NextResponse.json({ ok: false, error: "Sales Order not found." }, { status: 404 });
  }
  if (!salesOrderPaymentRequired(order)) {
    return NextResponse.json({
      ok: true,
      paymentRequired: false,
      salesOrder: toCustomerSalesOrderView(order),
    });
  }
  if (!isStripeConfigured() || !getStripePublishableKey()) {
    return NextResponse.json({
      ok: true,
      paymentRequired: true,
      embeddedPaymentAvailable: false,
      salesOrder: toCustomerSalesOrderView(order),
    });
  }
  try {
    const created = await createSalesOrderPaymentIntent(order.id);
    return NextResponse.json({
      ok: true,
      paymentRequired: true,
      embeddedPaymentAvailable: true,
      clientSecret: created.clientSecret,
      paymentIntentId: created.paymentIntentId,
      publishableKey: getStripePublishableKey(),
      salesOrder: toCustomerSalesOrderView(created.order),
    });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to start payment." },
      { status: 400 }
    );
  }
}
