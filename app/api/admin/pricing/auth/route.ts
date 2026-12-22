import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Separate pricing password is retired. Pricing uses the unified admin session. */
export async function POST() {
  return NextResponse.json(
    { ok: false, error: "Sign in through Bandit Wire Admin. A separate pricing password is no longer used." },
    { status: 401 }
  );
}

export async function GET(request: NextRequest) {
  const ok = isAdminAuthenticated(request);
  return NextResponse.json({ ok, configured: true }, { status: ok ? 200 : 401 });
}
