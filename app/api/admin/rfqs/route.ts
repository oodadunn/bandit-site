import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { createAdminRfq, listAdminRfqs } from "@/lib/one-off-rfq";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

function requestOrigin(request: NextRequest): string {
  return request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  try {
    const rfqs = await listAdminRfqs(requestOrigin(request));
    return NextResponse.json({ ok: true, rfqs });
  } catch (error) {
    console.error("list rfqs failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to list RFQs." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  try {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const detail = await createAdminRfq({
      brand: body.brand,
      buyer_name: body.buyer_name,
      buyer_company: body.buyer_company,
      buyer_email: body.buyer_email,
      notes: body.notes,
      lines: Array.isArray(body.lines) ? (body.lines as never[]) : [],
      origin: requestOrigin(request),
    });
    return NextResponse.json({ ok: true, ...detail });
  } catch (error) {
    console.error("create rfq failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to create RFQ." },
      { status: 500 }
    );
  }
}
