import { NextRequest } from "next/server";
import { verifyAdminPricingToken } from "@/lib/vendor-pricing-tokens";

export const ADMIN_PRICING_COOKIE = "bandit-pricing-admin";

export function readAdminPricingToken(request: NextRequest): string | null {
  const header = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
  if (header) return header;
  const cookie = request.cookies.get(ADMIN_PRICING_COOKIE)?.value;
  if (cookie) return cookie;
  const urlToken = request.nextUrl.searchParams.get("token");
  return urlToken;
}

export function isAdminPricingAuthenticated(request: NextRequest): boolean {
  return verifyAdminPricingToken(readAdminPricingToken(request)).ok;
}
