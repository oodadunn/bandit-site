import { NextRequest, NextResponse } from "next/server";
import { getSiteBaseUrl, getStripe, isStripeConfigured, stripeNotConfiguredResponse } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const stripe = getStripe();
  if (!stripe || !isStripeConfigured()) {
    return NextResponse.json(stripeNotConfiguredResponse(), { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as { session_id?: string; sessionId?: string };
  const sessionId = (body.session_id || body.sessionId || "").trim();
  if (!sessionId) {
    return NextResponse.json({ ok: false, error: "Checkout session_id is required." }, { status: 400 });
  }

  try {
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
    if (!customerId) {
      return NextResponse.json({ ok: false, error: "No Stripe customer is attached to this session." }, { status: 400 });
    }

    const portal = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${getSiteBaseUrl()}/checkout/success?session_id=${encodeURIComponent(sessionId)}`,
    });
    return NextResponse.json({ ok: true, url: portal.url });
  } catch (error) {
    console.error("stripe portal session failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to open the billing portal." },
      { status: 502 }
    );
  }
}
