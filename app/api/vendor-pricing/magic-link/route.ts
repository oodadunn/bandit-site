import { NextRequest, NextResponse } from "next/server";
import { isAdminPricingAuthenticated } from "@/lib/admin-pricing-auth";
import { getSiteBaseUrl } from "@/lib/stripe";
import {
  ensureEnvVendorProfile,
  getVendorProfile,
  listVendorProfiles,
  upsertVendorProfile,
} from "@/lib/vendor-pricing-store";
import { createVendorMagicToken, vendorTokenConfigured } from "@/lib/vendor-pricing-tokens";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isAdminPricingAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  if (!vendorTokenConfigured()) {
    return NextResponse.json({ ok: false, error: "Vendor link signing is not configured." }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as {
    vendorId?: string;
    email?: string;
    vendorName?: string;
    contactName?: string;
    expiresInHours?: number;
  };

  let vendor = body.vendorId ? await getVendorProfile(body.vendorId) : null;
  if (!vendor) {
    const profiles = await listVendorProfiles();
    vendor = profiles[0] ?? (await ensureEnvVendorProfile());
  }

  const email = (body.email || vendor.allowed_emails[0] || "").trim().toLowerCase();
  if (!email.includes("@")) {
    return NextResponse.json({ ok: false, error: "Vendor email required." }, { status: 400 });
  }

  if (body.vendorName || body.contactName || !vendor.allowed_emails.includes(email)) {
    vendor = await upsertVendorProfile({
      id: vendor.id,
      vendor_name: body.vendorName || vendor.vendor_name,
      contact_name: body.contactName || vendor.contact_name,
      allowed_emails: Array.from(new Set([...vendor.allowed_emails, email])),
      notes: vendor.notes,
    });
  }

  const hours = Math.min(24 * 30, Math.max(1, Number(body.expiresInHours) || 72));
  const token = createVendorMagicToken({
    vendorId: vendor.id,
    email,
    exp: Math.floor(Date.now() / 1000) + hours * 3600,
  });
  if (!token) {
    return NextResponse.json({ ok: false, error: "Unable to sign vendor link." }, { status: 503 });
  }

  const url = `${getSiteBaseUrl()}/vendor/pricing?token=${encodeURIComponent(token)}`;
  return NextResponse.json({
    ok: true,
    url,
    expiresInHours: hours,
    vendor: { id: vendor.id, name: vendor.vendor_name, contactName: vendor.contact_name, email },
  });
}
