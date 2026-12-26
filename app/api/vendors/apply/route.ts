import { NextRequest, NextResponse } from "next/server";
import {
  loadVendorInvite,
  parseProductLines,
  parseWarehouseZips,
  submitVendorSetupPacket,
} from "@/lib/vendor-onboarding";
import { confirmVendorPacketReceipt, notifyAdminOfVendorPacket } from "@/lib/vendor-onboarding-emails";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token");
  if (!token) return NextResponse.json({ ok: true, invite: null });
  try {
    const invite = await loadVendorInvite(token);
    if (!invite) return NextResponse.json({ ok: false, error: "This setup link is invalid or expired." }, { status: 404 });
    return NextResponse.json({
      ok: true,
      invite: {
        legal_name: invite.name,
        dba_name: invite.dba_name,
        contact_name: invite.contact_name,
        email: invite.email,
        phone: invite.phone,
        remit_email: invite.remit_email,
        payment_terms: invite.payment_terms,
        remittance_method: invite.remittance_method,
        warehouse_zips: invite.warehouse_zips,
        lead_time_days: invite.lead_time_days,
        product_lines: invite.product_lines,
      },
    });
  } catch (error) {
    console.error("vendor invite lookup failed", error);
    return NextResponse.json({ ok: false, error: "Unable to load this setup link." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const vendor = await submitVendorSetupPacket({
      token: String(form.get("token") || "") || null,
      legal_name: String(form.get("legal_name") || ""),
      dba_name: String(form.get("dba_name") || ""),
      contact_name: String(form.get("contact_name") || ""),
      email: String(form.get("email") || ""),
      phone: String(form.get("phone") || ""),
      remit_email: String(form.get("remit_email") || ""),
      payment_terms: String(form.get("payment_terms") || "Net 45"),
      remittance_method: String(form.get("remittance_method") || "ACH"),
      warehouse_zips: parseWarehouseZips(String(form.get("warehouse_zips") || "")),
      lead_time_days: Number(form.get("lead_time_days") || 0),
      product_lines: parseProductLines(form.getAll("product_lines").map(String)),
      sms_opt_in: String(form.get("sms_opt_in") || ""),
    });

    await Promise.all([
      notifyAdminOfVendorPacket(vendor).catch((error) => console.error("vendor packet admin email failed", error)),
      confirmVendorPacketReceipt(vendor).catch((error) => console.error("vendor packet confirmation email failed", error)),
    ]);

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to submit this setup packet.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
