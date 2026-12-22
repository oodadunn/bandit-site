import { NextRequest, NextResponse } from "next/server";
import { applyAdminSessionCookie, verifyAdminMagicToken } from "@/lib/admin-auth";
import { getSiteBaseUrl } from "@/lib/stripe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") || "";
  const next = request.nextUrl.searchParams.get("next");
  const verified = await verifyAdminMagicToken(token);
  const loginUrl = new URL("/admin", getSiteBaseUrl());
  if (!verified.ok) {
    loginUrl.searchParams.set("error", "link");
    return NextResponse.redirect(loginUrl);
  }
  const destPath = next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin/dashboard";
  const response = NextResponse.redirect(new URL(destPath, getSiteBaseUrl()));
  return applyAdminSessionCookie(response, verified.email);
}
