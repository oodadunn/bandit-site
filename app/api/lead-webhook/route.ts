import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { convertLeadToAccount } from "@/lib/crm";
import type { Lead } from "@/lib/supabase";
import { syncLeadToAttio } from "@/lib/attio";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { buildQuoteNotificationEmail } from "@/lib/order-emails";
import { appendTaxExemptionToNotes, parseTaxExemption, type TaxExemptionInput } from "@/lib/tax-exemption";
import { appendSmsOptInToNotes, parseSmsOptIn } from "@/lib/sms-compliance";

// This route receives a lead submission, auto-converts it into the CRM
// (Account + Contact + Deal), and forwards to the n8n webhook for any
// downstream automation (HubSpot, email, SMS, etc).
export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as Partial<Lead> & TaxExemptionInput & { id?: string; sms_opt_in?: unknown };
    const taxExemption = parseTaxExemption(body);
    const smsOptIn = parseSmsOptIn(body.sms_opt_in);

    // ---------- 1. Make sure the lead exists in Supabase ----------
    const sb = getSupabaseAdmin();
    let leadRow: (Lead & { id: string }) | null = null;

    if (body.id) {
      const { data } = await sb.from("leads").select("*").eq("id", body.id).single();
      if (data) leadRow = data as Lead & { id: string };
    }

    if (!leadRow) {
      // Client didn't pre-insert (or insert failed) — create the row here.
      const insertPayload: Partial<Lead> = {
        form_type: (body.form_type as Lead["form_type"]) || "service_quote",
        name: body.name,
        company: body.company,
        email: body.email,
        phone: body.phone,
        address: body.address,
        state: body.state,
        city: body.city,
        equipment_type: body.equipment_type,
        issue_description: appendSmsOptInToNotes(
          appendTaxExemptionToNotes(body.issue_description, taxExemption) || body.issue_description,
          smsOptIn
        ),
        urgency: body.urgency,
        quantity: body.quantity,
        product_type: body.product_type,
        budget_range: body.budget_range,
      };
      const { data, error } = await sb
        .from("leads")
        .insert(insertPayload)
        .select("*")
        .single();
      if (error) {
        console.error("lead insert failed:", error);
      } else {
        leadRow = data as Lead & { id: string };
      }
    }

    // ---------- 2. Auto-convert into CRM ----------
    let convert: Awaited<ReturnType<typeof convertLeadToAccount>> | null = null;
    if (leadRow) {
      try {
        convert = await convertLeadToAccount(leadRow);
      } catch (err) {
        console.error("convertLeadToAccount failed:", err);
      }
    }

    const notification = buildQuoteNotificationEmail({
      title: "New Bandit Wire lead / quote request",
      taxExemption,
      lines: [
        `Form: ${body.form_type || leadRow?.form_type || "service_quote"}`,
        `Customer: ${body.name || leadRow?.name || ""} <${body.email || leadRow?.email || ""}>`,
        body.company || leadRow?.company ? `Company: ${body.company || leadRow?.company}` : null,
        body.phone || leadRow?.phone ? `Phone: ${body.phone || leadRow?.phone}` : null,
        `SMS opt-in: ${smsOptIn ? "yes" : "no"}`,
        body.equipment_type || leadRow?.equipment_type
          ? `Baler / equipment: ${body.equipment_type || leadRow?.equipment_type}`
          : null,
        body.quantity || leadRow?.quantity ? `Quantity: ${body.quantity || leadRow?.quantity}` : null,
        body.issue_description || leadRow?.issue_description
          ? `Notes: ${body.issue_description || leadRow?.issue_description}`
          : null,
        body.city || body.state || leadRow?.city || leadRow?.state
          ? `Location: ${[body.city || leadRow?.city, body.state || leadRow?.state].filter(Boolean).join(", ")}`
          : null,
      ],
    });
    try {
      await sendEmail({
        to: orderNotifyEmail(),
        subject: `Bandit Wire lead: ${body.company || body.name || "quote request"}`,
        text: notification.text,
        html: wrapEmailHtml("Lead notification", `<p>A new Bandit Wire lead is ready for follow-up.</p>`, {
          cards: [
            {
              title: "Lead",
              rows: [
                { label: "Form", value: body.form_type || leadRow?.form_type || "service_quote" },
                { label: "Customer", value: `${body.name || leadRow?.name || ""} <${body.email || leadRow?.email || ""}>` },
                { label: "Company", value: body.company || leadRow?.company },
                { label: "Phone", value: body.phone || leadRow?.phone },
                { label: "Equipment", value: body.equipment_type || leadRow?.equipment_type },
                { label: "Quantity", value: body.quantity || leadRow?.quantity },
                { label: "Location", value: [body.city || leadRow?.city, body.state || leadRow?.state].filter(Boolean).join(", ") },
                { label: "Notes", value: body.issue_description || leadRow?.issue_description },
              ],
            },
          ],
        }),
        tags: ["lead-request"],
      });
    } catch (error) {
      console.error("lead notification email failed", error);
    }

    try {
      await syncLeadToAttio({
        email: body.email || leadRow?.email,
        name: body.name || leadRow?.name,
        phone: body.phone || leadRow?.phone,
        companyName: body.company || leadRow?.company,
        note: {
          formType: body.form_type || leadRow?.form_type || "quote_request",
          balerType: body.equipment_type || leadRow?.equipment_type || null,
          wireSpecs: body.product_type || leadRow?.product_type || null,
          quantity: body.quantity || leadRow?.quantity || null,
          notes: body.issue_description || leadRow?.issue_description || null,
          taxExemption,
          customerName: body.name || leadRow?.name,
          customerEmail: body.email || leadRow?.email,
          companyName: body.company || leadRow?.company,
          phone: body.phone || leadRow?.phone,
          city: body.city || leadRow?.city,
          state: body.state || leadRow?.state,
        },
      });
    } catch (error) {
      console.error("Attio lead sync failed", error);
    }

    // ---------- 3. Forward to n8n (best-effort) ----------
    const n8nWebhookUrl = process.env.N8N_LEAD_WEBHOOK_URL;
    let routed = false;
    if (n8nWebhookUrl) {
      try {
        const res = await fetch(n8nWebhookUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...body,
            lead_id: leadRow?.id,
            account_id: convert?.account_id,
            deal_id: convert?.deal_id,
            source: "banditwire.com",
            site: "banditwire.com",
            timestamp: new Date().toISOString(),
          }),
        });
        routed = res.ok;
      } catch (err) {
        console.error("n8n webhook failed:", err);
      }
    }

    return NextResponse.json({
      ok: true,
      routed,
      lead_id: leadRow?.id ?? null,
      account_id: convert?.account_id ?? null,
      deal_id: convert?.deal_id ?? null,
      account_created: convert?.account_created ?? false,
    });
  } catch (err) {
    console.error("Lead webhook error:", err);
    return NextResponse.json({ ok: true, routed: false });
  }
}
