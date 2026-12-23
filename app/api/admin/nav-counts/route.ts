import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getAdminNavCounts } from "@/lib/admin-nav-counts";
import { EMPTY_ADMIN_NAV_COUNTS } from "@/lib/admin-nav";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  if (!isAdminAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  try {
    const counts = await getAdminNavCounts();
    return NextResponse.json({ ok: true, counts });
  } catch (error) {
    console.error("admin nav counts failed", error);
    return NextResponse.json({ ok: true, counts: EMPTY_ADMIN_NAV_COUNTS });
  }
}
