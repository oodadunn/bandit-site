import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { buildBuyerQuoteSummary, getAdminRfqDetail, inviteVendorsToRfq } from "@/lib/one-off-rfq";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  try {
    const detail = await getAdminRfqDetail(id, request.nextUrl.origin);
    if (!detail) return NextResponse.json({ ok: false, error: "RFQ not found." }, { status: 404 });
    const margin = Number(request.nextUrl.searchParams.get("margin") || "20");
    return NextResponse.json({
      ok: true,
      ...detail,
      quote_summary: buildBuyerQuoteSummary(detail, Number.isFinite(margin) ? margin : 20),
    });
  } catch (error) {
    console.error("load rfq failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to load RFQ." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  const { id } = await context.params;
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const vendorIds = Array.isArray(body.vendor_ids) ? body.vendor_ids.map((value) => String(value)) : [];
    if (!vendorIds.length) {
      return NextResponse.json({ ok: false, error: "Select at least one vendor." }, { status: 400 });
    }
    const detail = await inviteVendorsToRfq(id, vendorIds, request.nextUrl.origin);
    return NextResponse.json({ ok: true, ...detail, quote_summary: buildBuyerQuoteSummary(detail, 20) });
  } catch (error) {
    console.error("invite rfq vendors failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to invite vendors." },
      { status: 500 }
    );
  }
}
