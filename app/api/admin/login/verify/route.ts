import { NextRequest, NextResponse } from "next/server";
import {
  applyAdminSessionCookie,
  GENERIC_CODE_FAILED,
  verifyAdminEmailCode,
  verifyAdminMagicToken,
} from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      email?: string;
      code?: string;
      token?: string;
      purpose?: "magic_link" | "password_2fa";
    };
    const verified = body.token
      ? await verifyAdminMagicToken(String(body.token))
      : await verifyAdminEmailCode(String(body.email || ""), String(body.code || ""), body.purpose === "password_2fa" ? "password_2fa" : "magic_link");
    if (!verified.ok) {
      return NextResponse.json({ ok: false, error: verified.error || GENERIC_CODE_FAILED }, { status: 401 });
    }
    const response = NextResponse.json({ ok: true });
    return applyAdminSessionCookie(response, verified.email);
  } catch (error) {
    console.error("admin verify error", error);
    return NextResponse.json({ ok: false, error: GENERIC_CODE_FAILED }, { status: 500 });
  }
}
