import { NextRequest, NextResponse } from "next/server";
import { sendAccountMagicLink } from "@/lib/account-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as {
    email?: string;
    name?: string;
    company?: string;
  };
  const result = await sendAccountMagicLink({
    email: body.email || "",
    name: body.name,
    company: body.company,
  });
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
