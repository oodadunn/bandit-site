import { NextRequest, NextResponse } from "next/server";
import { isStripeConfigured, stripeNotConfiguredResponse } from "@/lib/stripe";
import { verifyPostponeToken } from "@/lib/subscription-token";
import { loadSubscriptionSummary, postponeSubscription } from "@/lib/subscription-summary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_WEEKS = new Set([1, 2, 4]);

async function summaryForToken(token: string | null) {
  const verified = verifyPostponeToken(token);
  if (!verified.ok) return { error: verified.error, status: 400 as const };
  if (!isStripeConfigured()) return { error: stripeNotConfiguredResponse().error, status: 503 as const };

  const summary = await loadSubscriptionSummary(verified.payload.subscriptionId);
  if (!summary) return { error: "Subscription not found.", status: 404 as const };
  if (summary.customerEmail && summary.customerEmail.toLowerCase() !== verified.payload.customerEmail.toLowerCase()) {
    return { error: "This postpone link does not match the subscription customer.", status: 403 as const };
  }
  return { summary, payload: verified.payload };
}

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  const result = await summaryForToken(token);
  if ("error" in result) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true, subscription: result.summary });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => ({}))) as { token?: string; weeks?: number };
  const weeks = Number(body.weeks);
  if (!ALLOWED_WEEKS.has(weeks)) {
    return NextResponse.json({ ok: false, error: "Choose a postpone window of 1, 2, or 4 weeks." }, { status: 400 });
  }

  const result = await summaryForToken(body.token ?? null);
  if ("error" in result) {
    return NextResponse.json({ ok: false, error: result.error }, { status: result.status });
  }

  const postponed = await postponeSubscription(result.summary.subscriptionId, weeks as 1 | 2 | 4);
  if (!postponed.ok) {
    return NextResponse.json({ ok: false, error: postponed.error }, { status: 502 });
  }
  return NextResponse.json({
    ok: true,
    postponed: true,
    weeks,
    subscription: postponed.summary,
    message: `Your next shipment is now scheduled for ${postponed.summary.nextChargeAt ?? "the updated date"}.`,
  });
}
