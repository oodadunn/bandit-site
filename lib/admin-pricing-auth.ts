import { NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";

/** Pricing APIs now share the unified admin session. */
export function isAdminPricingAuthenticated(request: NextRequest): boolean {
  return isAdminAuthenticated(request);
}
