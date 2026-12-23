import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { listPendingVendors, markVendorReminderSent } from "@/lib/vendor-onboarding";
import { remindAdminOfPendingVendors } from "@/lib/vendor-onboarding-emails";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function authorized(request: NextRequest): boolean {
  if (isAdminAuthenticated(request)) return true;
  const secret = process.env.CRON_SECRET?.trim();
  const header = request.headers.get("authorization") || "";
  return Boolean(secret && header === `Bearer ${secret}`);
}

export async function GET(request: NextRequest) {
  if (!authorized(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const pending = await listPendingVendors();
  const due = pending.filter((vendor) => {
    if (!vendor.onboarding_reminder_sent_at) return true;
    return Date.now() - new Date(vendor.onboarding_reminder_sent_at).getTime() >= 20 * 60 * 60 * 1000;
  });
  if (due.length) {
    await remindAdminOfPendingVendors(due);
    await Promise.all(due.map((vendor) => markVendorReminderSent(vendor.id)));
  }
  return NextResponse.json({ ok: true, reminded: due.length, pending: pending.length });
}
