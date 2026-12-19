/**
 * Stripe / ACH hooks for Bandit Wire LLC.
 *
 * Checkout stays inactive until STRIPE_SECRET_KEY is present. Builds and
 * quote requests must succeed with no Stripe environment variables.
 */
export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
}

export function getStripePublishableKey(): string | null {
  return process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || null;
}

export type CheckoutIntent = {
  mode: "payment" | "setup";
  successUrl: string;
  cancelUrl: string;
  customerEmail?: string;
  metadata?: Record<string, string>;
};

export async function createStripeCheckoutSession(intent: CheckoutIntent): Promise<
  | { ok: true; url: string }
  | { ok: false; reason: "not_configured" | "not_implemented"; message: string }
> {
  if (!isStripeConfigured()) {
    return {
      ok: false,
      reason: "not_configured",
      message: "Card and ACH checkout will activate after Bandit Wire LLC Stripe keys are added.",
    };
  }

  // Session creation is intentionally deferred until live pricing is on and
  // Stripe keys are installed. Keep this function as the single activation point.
  void intent;
  return {
    ok: false,
    reason: "not_implemented",
    message: "Stripe keys are present. Enable live checkout after final margin review.",
  };
}
