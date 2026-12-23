import { NextRequest, NextResponse } from "next/server";
import {
  loadVendorInvite,
  parseProductLines,
  parseWarehouseZips,
  submitVendorSetupPacket,
  W9_MAX_BYTES,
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
    const file = form.get("w9");
    let w9File: { filename: string; bytes: Buffer; contentType: string } | null = null;
    if (file instanceof File && file.size > 0) {
      if (file.size > W9_MAX_BYTES) {
        return NextResponse.json({ ok: false, error: "W-9 PDF must be 10MB or smaller." }, { status: 400 });
      }
      w9File = {
        filename: file.name || "w9.pdf",
        bytes: Buffer.from(await file.arrayBuffer()),
        contentType: file.type || "application/pdf",
      };
    }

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
      remit_street: String(form.get("remit_street") || ""),
      remit_city: String(form.get("remit_city") || ""),
      remit_state: String(form.get("remit_state") || ""),
      remit_zip: String(form.get("remit_zip") || ""),
      remit_mailing_address: String(form.get("remit_mailing_address") || ""),
      warehouse_zips: parseWarehouseZips(String(form.get("warehouse_zips") || "")),
      lead_time_days: Number(form.get("lead_time_days") || 0),
      product_lines: parseProductLines(form.getAll("product_lines").map(String)),
      w9_via_mercury: String(form.get("w9_via_mercury") || "") === "true",
      w9_file: w9File,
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
