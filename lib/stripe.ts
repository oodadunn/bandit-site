/**
 * Stripe client for Bandit Wire LLC checkout, billing portal, and webhooks.
 *
 * Builds and quote requests succeed with no Stripe environment variables.
 * Callers must handle a missing STRIPE_SECRET_KEY without throwing during SSR.
 */
import Stripe from "stripe";

let cached: Stripe | null = null;
let cachedKey: string | null = null;

export function getStripeSecretKey(): string | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  return key ? key : null;
}

export function isStripeConfigured(): boolean {
  return Boolean(getStripeSecretKey());
}

export function getStripe(): Stripe | null {
  const key = getStripeSecretKey();
  if (!key) return null;
  if (!cached || cachedKey !== key) {
    cached = new Stripe(key, { apiVersion: "2026-12-16.endive" });
    cachedKey = key;
  }
  return cached;
}

export function getStripeWebhookSecret(): string | null {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret ? secret : null;
}

export function getStripePublishableKey(): string | null {
  const key = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?.trim();
  return key ? key : null;
}

export function isStripePublishableConfigured(): boolean {
  return Boolean(getStripePublishableKey());
}

export function getSiteBaseUrl(): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  return "https://www.banditwire.com";
}

export function stripeNotConfiguredResponse() {
  return {
    ok: false as const,
    error: "Checkout is unavailable until Stripe is configured.",
  };
}
