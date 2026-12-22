import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { linkWireOrdersToCustomer } from "@/lib/account-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  const { data, error } = await getSupabaseAdmin().auth.getUser(token);
  if (error || !data.user?.email) {
    return NextResponse.json({ ok: false, error: "Sign in required." }, { status: 401 });
  }
  const linked = await linkWireOrdersToCustomer(data.user.id, data.user.email);
  return NextResponse.json({ ok: true, linked });
}
