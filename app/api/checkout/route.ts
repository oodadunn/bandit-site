import { NextRequest, NextResponse } from "next/server";
import { createCheckoutSession, type CheckoutRequestBody } from "@/lib/checkout";
import {
  DIRECT_CHECKOUT_PAUSED_MESSAGE,
  isDirectCheckoutEnabled,
} from "@/lib/direct-checkout";
import { isStripeConfigured } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Compatibility alias for the original checkout hook. Prefer POST /api/stripe/checkout. */
export async function POST(request: NextRequest) {
  if (!isDirectCheckoutEnabled()) {
    return NextResponse.json({ ok: false, error: DIRECT_CHECKOUT_PAUSED_MESSAGE }, { status: 503 });
  }
  const body = (await request.json().catch(() => ({}))) as CheckoutRequestBody;
  const session = await createCheckoutSession(body);
  if (!session.ok) {
    return NextResponse.json({ ok: false, error: session.error }, { status: session.status });
  }
  return NextResponse.json({ ok: true, url: session.url, id: session.id });
}

export async function GET() {
  return NextResponse.json({
    stripeConfigured: isStripeConfigured(),
    livePricing: true,
    directCheckoutEnabled: isDirectCheckoutEnabled(),
  });
}
