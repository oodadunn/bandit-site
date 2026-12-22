import { NextRequest, NextResponse } from "next/server";
import { GENERIC_SIGNIN_FAILED, requestAdminPasswordChallenge } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
    const result = await requestAdminPasswordChallenge(String(body.email || ""), String(body.password || ""));
    if (!result.ok) {
      return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
    }
    return NextResponse.json({ ok: true, needsCode: true, purpose: "password_2fa", message: result.message });
  } catch (error) {
    console.error("admin password challenge error", error);
    return NextResponse.json({ ok: false, error: GENERIC_SIGNIN_FAILED }, { status: 500 });
  }
}
