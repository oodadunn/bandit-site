import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Password-only sessions are retired. Use magic link or email + password + 2FA. */
export async function POST() {
  return NextResponse.json(
    {
      ok: false,
      error: "Password-only admin login is no longer available. Sign in with a magic link or email, password, and a 6-digit code.",
    },
    { status: 410 }
  );
}
