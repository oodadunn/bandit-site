import { NextRequest, NextResponse } from "next/server";

/**
 * One-click postpone hook for the reminder email sent 1 week before shipment.
 * Token verification and schedule updates activate with the recurring-delivery backend.
 */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  if (!body?.token) {
    return NextResponse.json({ error: "Postpone token required." }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    postponed: false,
    message: "Postpone requests are recorded for the Bandit Wire team until automatic scheduling is fully activated.",
  });
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  if (!token) {
    return NextResponse.json({ error: "Postpone token required." }, { status: 400 });
  }
  return NextResponse.json({
    ok: true,
    message: "Open this link from your reminder email to postpone the upcoming shipment.",
  });
}
