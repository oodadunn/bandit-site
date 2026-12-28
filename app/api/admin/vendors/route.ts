import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listAllVendors } from "@/lib/purchase-orders";

import {
  createVendorInvite,
  listPendingVendors,
  markVendorReminderSent,
  signedVendorW9Url,
  vendorApprovalGate,
} from "@/lib/vendor-onboarding";
import { emailVendorSetupInvite, remindAdminOfPendingVendors } from "@/lib/vendor-onboarding-emails";
import { currentMercurySyncStatus, syncVendorsWithMercury, type MercurySyncStatus } from "@/lib/mercury-vendor-sync";
import { attachMagicLinkSummaries } from "@/lib/vendor-pricing-magic-link";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function unauthorized() {
  return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
}

async function vendorPayload(mercury: MercurySyncStatus) {
  const vendors = await listAllVendors();
  const withLinks = await Promise.all(
    vendors.map(async (vendor) => ({
      ...vendor,
      w9_signed_url: await signedVendorW9Url(vendor),
      approval: vendorApprovalGate(vendor),
    }))
  );
  return { vendors: await attachMagicLinkSummaries(withLinks), mercury };
}

export async function GET(request: NextRequest) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  try {
    const syncParam = request.nextUrl.searchParams.get("sync");
    const mercury =
      syncParam === "0" ? await currentMercurySyncStatus() : await syncVendorsWithMercury({ force: syncParam === "1" });
    const pending = await listPendingVendors();
    const due = pending.filter((vendor) => {
      if (!vendor.onboarding_reminder_sent_at) {
        return Date.now() - new Date(vendor.onboarding_submitted_at || 0).getTime() >= 20 * 60 * 60 * 1000;
      }
      return Date.now() - new Date(vendor.onboarding_reminder_sent_at).getTime() >= 20 * 60 * 60 * 1000;
    });
    if (due.length) {
      await remindAdminOfPendingVendors(due).catch((error) => console.error("vendor reminder email failed", error));
      await Promise.all(due.map((vendor) => markVendorReminderSent(vendor.id)));
    }
    const payload = await vendorPayload(mercury);
    return NextResponse.json({ ok: true, ...payload });
  } catch (error) {
    console.error("list vendors failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to list vendors." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isAdminAuthenticated(request)) return unauthorized();
  try {
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      email?: string;
      name?: string;
      contact_name?: string;
    };
    if (body.action === "sync_mercury") {
      const mercury = await syncVendorsWithMercury({ force: true });
      const payload = await vendorPayload(mercury);
      return NextResponse.json({ ok: true, ...payload });
    }
    if (body.action === "invite") {
      const vendor = await createVendorInvite({
        email: body.email || "",
        name: body.name,
        contact_name: body.contact_name,
      });
      const sent = await emailVendorSetupInvite({
        to: vendor.email || body.email || "",
        vendorName: vendor.contact_name || vendor.name,
        token: vendor.onboarding_token,
      });
      if (!sent.ok) {
        return NextResponse.json({ ok: false, error: sent.error || "Unable to email the setup link." }, { status: 400 });
      }
      return NextResponse.json({ ok: true, vendor });
    }
    return NextResponse.json({ ok: false, error: "Unknown vendor action." }, { status: 400 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Unable to update vendors." },
      { status: 400 }
    );
  }
}
