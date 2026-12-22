import { NextRequest, NextResponse } from "next/server";
import { GENERIC_MAGIC_SENT, requestAdminMagicLink } from "@/lib/admin-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as { email?: string };
    const result = await requestAdminMagicLink(String(body.email || ""));
    return NextResponse.json({ ok: true, message: result.message || GENERIC_MAGIC_SENT });
  } catch (error) {
    console.error("admin magic link error", error);
    return NextResponse.json({ ok: true, message: GENERIC_MAGIC_SENT });
  }
}
