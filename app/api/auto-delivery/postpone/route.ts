import { NextRequest, NextResponse } from "next/server";
import { isStripeConfigured, stripeNotConfiguredResponse } from "@/lib/stripe";
import { verifyPostponeToken } from "@/lib/subscription-token";
import { loadSubscriptionSummary, postponeSubscription } from "@/lib/subscription-summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Compatibility alias. Prefer GET/POST /api/subscriptions/postpone. */
export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const verified = verifyPostponeToken(token);
  if (!verified.ok) return NextResponse.json({ ok: false, error: verified.error }, { status: 400 });
  if (!isStripeConfigured()) return NextResponse.json(stripeNotConfiguredResponse(), { status: 503 });
  const summary = await loadSubscriptionSummary(verified.payload.subscriptionId);
  if (!summary) return NextResponse.json({ ok: false, error: "Subscription not found." }, { status: 404 });
  return NextResponse.json({ ok: true, subscription: summary });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; weeks?: number };
  const verified = verifyPostponeToken(body.token);
  if (!verified.ok) return NextResponse.json({ ok: false, error: verified.error }, { status: 400 });
  if (!isStripeConfigured()) return NextResponse.json(stripeNotConfiguredResponse(), { status: 503 });
  const weeks = body.weeks === 2 || body.weeks === 4 ? body.weeks : 1;
  const postponed = await postponeSubscription(verified.payload.subscriptionId, weeks);
  if (!postponed.ok) return NextResponse.json({ ok: false, error: postponed.error }, { status: 502 });
  return NextResponse.json({ ok: true, postponed: true, subscription: postponed.summary });
}
