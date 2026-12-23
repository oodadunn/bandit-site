import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listOpsOrders, summarizeOpsOrders } from "@/lib/order-to-cash";
import { listVendors } from "@/lib/purchase-orders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const status = request.nextUrl.searchParams.get("status");
    const archivedParam = request.nextUrl.searchParams.get("archived");
    const archived = archivedParam === "1" || archivedParam === "only" ? "only" : "exclude";
    const [orders, allOrders, vendors] = await Promise.all([
      listOpsOrders(status, { archived }),
      listOpsOrders(null, { archived: "include" }),
      listVendors(),
    ]);
    return NextResponse.json({
      ok: true,
      orders,
      vendors,
      summary: summarizeOpsOrders(allOrders),
    });
  } catch (error) {
    console.error("list ops orders failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to list orders." },
      { status: 500 }
    );
  }
}
