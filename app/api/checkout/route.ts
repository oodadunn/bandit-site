import { NextRequest, NextResponse } from "next/server";
import { createStripeCheckoutSession, isStripeConfigured } from "@/lib/stripe";
import { isLivePricingEnabled } from "@/lib/pricing";
import { BRAND } from "@/lib/brand";

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => ({}));
  if (!isLivePricingEnabled() || !isStripeConfigured()) {
    return NextResponse.json({
      ok: false,
      mode: "quote",
      message: "Checkout is not active. Submit a quote request and Bandit Wire will confirm the delivered total.",
    }, { status: 409 });
  }

  const origin = request.headers.get("origin") || BRAND.siteUrl;
  const session = await createStripeCheckoutSession({
    mode: body.mode === "setup" ? "setup" : "payment",
    successUrl: `${origin}/reorder?checkout=success`,
    cancelUrl: `${origin}/wire/order?checkout=cancel`,
    customerEmail: typeof body.email === "string" ? body.email : undefined,
    metadata: { source: "banditwire.com" },
  });

  if (!session.ok) {
    return NextResponse.json({ ok: false, mode: "quote", message: session.message }, { status: 409 });
  }
  return NextResponse.json({ ok: true, url: session.url });
}

export async function GET() {
  return NextResponse.json({
    stripeConfigured: isStripeConfigured(),
    livePricing: isLivePricingEnabled(),
  });
}
