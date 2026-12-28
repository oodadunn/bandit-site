import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { sendEmail } from "@/lib/email";
import {
  appendOpsOrderActivity,
  ensureSalesOrderIdentity,
  getOpsOrder,
  recordVendorQuote,
  reviseSalesOrder,
  setOpsOrderArchived,
  updateOpsOrder,
} from "@/lib/order-to-cash";
import { ensureVendorTrackingToken, vendorTrackingUrl } from "@/lib/vendor-tracking-link";
import {
  buildCustomerDeliveredQuoteEmail,
  buildDeliveredConfirmationEmail,
  buildShippedUpdateEmail,
  buildVendorFreightRequestDraft,
  vendorFreightSendPayload,
} from "@/lib/order-to-cash-emails";
import { applyQuotedVendorCosts, createPurchaseOrder, listVendors } from "@/lib/purchase-orders";
import { createAndSendSalesOrderInvoice } from "@/lib/sales-order-stripe";
import { syncOpsOrderDealBestEffort } from "@/lib/attio-order-sync";
import {
  ensureVendorRfqResponseToken,
  estimateVendorWireCostCents,
  listVendorRfqViews,
  saveVendorRfqQuote,
  selectVendorRfqWinner,
  upsertVendorRfq,
  vendorRfqQuoteUrl,
} from "@/lib/vendor-rfqs";
import { parseDestinationAccessorials } from "@/lib/freight/accessorials";
import { runShadowFreightQuotesForOrder } from "@/lib/freight/shadow-quotes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function dollarsToCents(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  if (!isAdminAuthenticated(request)) {
    return NextResponse.json({ ok: false, error: "Unauthorized." }, { status: 401 });
  }
  const { id } = await context.params;
  const order = await getOpsOrder(id);
  if (!order) return NextResponse.json({ ok: false, error: "Order not found." }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const action = String(body.action || "");

  try {
    if (action === "save_freight_draft") {
      const vendors = await listVendors();
      const vendor = vendors.find((row) => row.id === (body.vendor_id || order.vendor_id)) ?? vendors[0] ?? null;
      const draft = buildVendorFreightRequestDraft(order, vendor);
      const updated = await updateOpsOrder(order.id, {
        vendor_freight_email_subject: String(body.subject || draft.subject),
        vendor_freight_email_body: String(body.text || draft.text),
        vendor_id: typeof body.vendor_id === "string" ? body.vendor_id : order.vendor_id,
      });
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "send_freight" || action === "send_freight_rfqs") {
      const vendors = await listVendors();
      const requestedIds = Array.isArray(body.vendor_ids)
        ? body.vendor_ids.filter((value): value is string => typeof value === "string" && Boolean(value.trim()))
        : [typeof body.vendor_id === "string" ? body.vendor_id : order.vendor_id].filter(
            (value): value is string => Boolean(value)
          );
      const selectedVendors = requestedIds
        .map((id) => vendors.find((row) => row.id === id))
        .filter((vendor): vendor is NonNullable<typeof vendor> => Boolean(vendor));
      if (!selectedVendors.length) {
        return NextResponse.json({ ok: false, error: "Select at least one active vendor." }, { status: 400 });
      }

      const sentIds: string[] = [];
      for (const vendor of selectedVendors) {
        if (!vendor.email) {
          return NextResponse.json(
            { ok: false, error: `${vendor.name} is missing a vendor email.` },
            { status: 400 }
          );
        }
        const tokenRow = await ensureVendorRfqResponseToken(order.id, vendor.id);
        const quoteUrl = tokenRow.response_token ? vendorRfqQuoteUrl(tokenRow.response_token) : null;
        const payload = vendorFreightSendPayload(order, {
          vendor,
          quoteUrl,
          subject: selectedVendors.length === 1 && typeof body.subject === "string" ? body.subject : undefined,
          text: selectedVendors.length === 1 && typeof body.text === "string" ? body.text : undefined,
        });
        payload.to = vendor.email;
        const sent = await sendEmail(payload);
        if (!sent.ok) {
          return NextResponse.json({ ok: false, error: sent.error || `Unable to email ${vendor.name}.` }, { status: 400 });
        }
        const wireCost = await estimateVendorWireCostCents(order, vendor);
        await upsertVendorRfq(order.id, vendor.id, {
          status: "requested",
          email_subject: payload.subject,
          email_body: payload.text,
          requested_at: new Date().toISOString(),
          wire_cost_cents: wireCost,
        });
        sentIds.push(vendor.id);
      }

      const updated = await updateOpsOrder(order.id, {
        vendor_id: selectedVendors.length === 1 ? selectedVendors[0]?.id ?? order.vendor_id : order.vendor_id,
        vendor_freight_email_subject:
          selectedVendors.length === 1
            ? buildVendorFreightRequestDraft(order, selectedVendors[0]).subject
            : order.vendor_freight_email_subject,
        vendor_freight_requested_at: new Date().toISOString(),
        ops_status: "vendor_freight_requested",
      });
      return NextResponse.json({
        ok: true,
        order: updated,
        rfqs: await listVendorRfqViews(updated),
        sentVendorIds: sentIds,
      });
    }

    if (action === "save_rfq_quote") {
      const vendorId = typeof body.vendor_id === "string" ? body.vendor_id : "";
      if (!vendorId) return NextResponse.json({ ok: false, error: "Vendor is required." }, { status: 400 });
      await saveVendorRfqQuote(order.id, vendorId, {
        wire_cost_cents: dollarsToCents(body.vendor_wire_cost),
        freight_cost_cents: dollarsToCents(body.vendor_freight_cost),
        lead_time: typeof body.lead_time === "string" ? body.lead_time : null,
        notes: typeof body.notes === "string" ? body.notes : null,
      });
      return NextResponse.json({ ok: true, order, rfqs: await listVendorRfqViews(order) });
    }

    if (action === "select_rfq_winner") {
      const vendorId = typeof body.vendor_id === "string" ? body.vendor_id : "";
      if (!vendorId) return NextResponse.json({ ok: false, error: "Vendor is required." }, { status: 400 });
      const updated = await selectVendorRfqWinner(order.id, vendorId);
      await syncOpsOrderDealBestEffort(updated, null);
      return NextResponse.json({ ok: true, order: updated, rfqs: await listVendorRfqViews(updated) });
    }

    if (action === "record_vendor_quote") {
      const updated = await recordVendorQuote(order.id, {
        vendor_id: typeof body.vendor_id === "string" ? body.vendor_id : order.vendor_id,
        vendor_wire_cost_cents: dollarsToCents(body.vendor_wire_cost),
        vendor_freight_cost_cents: dollarsToCents(body.vendor_freight_cost),
        vendor_delivered_cost_cents: dollarsToCents(body.vendor_delivered_cost),
        vendor_quote_notes: typeof body.vendor_quote_notes === "string" ? body.vendor_quote_notes : null,
        target_margin_pct: body.target_margin_pct == null || body.target_margin_pct === "" ? 25 : Number(body.target_margin_pct),
        freight_markup_mode: typeof body.freight_markup_mode === "string" ? body.freight_markup_mode : undefined,
        customer_delivered_total_cents: dollarsToCents(body.customer_delivered_total),
        customer_total_override: Boolean(dollarsToCents(body.customer_delivered_total) != null),
      });
      await syncOpsOrderDealBestEffort(updated, null);
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "send_customer_quote") {
      const identified = await ensureSalesOrderIdentity(order);
      const email = buildCustomerDeliveredQuoteEmail(identified);
      if (!identified.email) {
        return NextResponse.json({ ok: false, error: "Customer email is missing." }, { status: 400 });
      }
      const sent = await sendEmail({
        to: identified.email,
        subject: email.subject,
        text: email.text,
        html: email.html,
        from: email.from,
        replyTo: email.replyTo,
        tags: ["customer-delivered-quote"],
      });
      if (!sent.ok) {
        return NextResponse.json({ ok: false, error: sent.error || "Unable to email customer." }, { status: 400 });
      }
      const updated = await updateOpsOrder(identified.id, {
        customer_quote_sent_at: new Date().toISOString(),
        ops_status: "customer_quoted",
      });
      await syncOpsOrderDealBestEffort(updated, null);
      return NextResponse.json({
        ok: true,
        order: updated,
        salesOrderUrl: `/orders/so/${updated.sales_order_token}`,
      });
    }

    if (action === "create_invoice") {
      const updated = await createAndSendSalesOrderInvoice(order.id);
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "create_draft_po") {
      if (!order.sales_order_signed_at) {
        return NextResponse.json({ ok: false, error: "Sign the Sales Order before creating a vendor PO." }, { status: 400 });
      }
      if (order.vendor_purchase_order_id) {
        return NextResponse.json({
          ok: true,
          order,
          purchaseOrderId: order.vendor_purchase_order_id,
          redirect: "/admin/purchase-orders",
        });
      }
      const created = await createPurchaseOrder({
        vendor_id: order.vendor_id,
        items: order.items.map((item) => ({ sku: item.product_id, quantity: item.quantity, description: item.product_name })),
        freight_cents: order.vendor_freight_cost_cents ?? 0,
        order_id: order.id,
        stripe_invoice_id: order.stripe_invoice_id,
        notes: order.sales_order_number ? `Sales Order ${order.sales_order_number}` : null,
        ship_to: {
          name: order.customer_name,
          company: order.company,
          line1: order.delivery_address,
          city: order.delivery_city,
          state: order.delivery_state,
          postal_code: order.delivery_zip,
          phone: order.phone,
          delivery_notes: order.customer_notes,
          country: "US",
        },
      });
      const priced = await applyQuotedVendorCosts(created.order.id, {
        vendor_wire_cost_cents: order.vendor_wire_cost_cents,
        vendor_freight_cost_cents: order.vendor_freight_cost_cents,
        vendor_delivered_cost_cents: order.vendor_delivered_cost_cents,
      });
      const updated = await updateOpsOrder(order.id, {
        vendor_purchase_order_id: priced.id,
        ops_status: "po_issued",
      });
      const withToken = await ensureVendorTrackingToken(updated.id);
      await appendOpsOrderActivity(order.id, {
        actor: "admin",
        action: "vendor_po_created",
        detail: `Draft PO ${priced.po_number} created.`,
      });
      return NextResponse.json({
        ok: true,
        order: withToken,
        purchaseOrder: priced,
        trackingLink: withToken.vendor_tracking_token ? vendorTrackingUrl(withToken.vendor_tracking_token) : null,
        redirect: "/admin/purchase-orders",
      });
    }

    if (action === "save_logistics") {
      const deliveredAt =
        typeof body.delivered_at === "string" && body.delivered_at
          ? new Date(body.delivered_at).toISOString()
          : order.delivered_at;
      const updated = await updateOpsOrder(order.id, {
        carrier_name: typeof body.carrier_name === "string" ? body.carrier_name : order.carrier_name,
        pro_bol_number: typeof body.pro_bol_number === "string" ? body.pro_bol_number : order.pro_bol_number,
        pickup_date: typeof body.pickup_date === "string" ? body.pickup_date : order.pickup_date,
        estimated_delivery_date:
          typeof body.estimated_delivery_date === "string" ? body.estimated_delivery_date : order.estimated_delivery_date,
        delivered_at: deliveredAt,
        logistics_notes: typeof body.logistics_notes === "string" ? body.logistics_notes : order.logistics_notes,
        tracking_url: typeof body.tracking_url === "string" ? body.tracking_url : order.tracking_url,
        ops_status: deliveredAt ? "delivered" : body.pro_bol_number || body.carrier_name ? "in_transit" : order.ops_status,
      });
      await appendOpsOrderActivity(order.id, {
        actor: "admin",
        action: "tracking_saved",
        detail: [updated.carrier_name, updated.pro_bol_number].filter(Boolean).join(" · ") || "Tracking updated.",
      });
      if (updated.ops_status === "delivered" && order.ops_status !== "delivered") {
        await syncOpsOrderDealBestEffort(updated, "delivered");
      } else if (updated.ops_status === "in_transit" && order.ops_status !== "in_transit") {
        await syncOpsOrderDealBestEffort(updated, "shipped");
      } else {
        await syncOpsOrderDealBestEffort(updated, null);
      }
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "send_shipped") {
      const email = buildShippedUpdateEmail(order);
      if (!order.email) return NextResponse.json({ ok: false, error: "Customer email is missing." }, { status: 400 });
      const sent = await sendEmail({
        to: order.email,
        subject: email.subject,
        text: email.text,
        html: email.html,
        from: email.from,
        replyTo: email.replyTo,
        tags: ["customer-shipped"],
      });
      if (!sent.ok) {
        return NextResponse.json({ ok: false, error: sent.error || "Unable to email customer." }, { status: 400 });
      }
      const updated = await updateOpsOrder(order.id, {
        shipped_notified_at: new Date().toISOString(),
        ops_status: "in_transit",
      });
      await appendOpsOrderActivity(order.id, {
        actor: "admin",
        action: "shipped_email_sent",
        detail: "Customer Order Shipped email sent.",
      });
      await syncOpsOrderDealBestEffort(updated, "shipped");
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "send_delivered") {
      const email = buildDeliveredConfirmationEmail(order);
      if (!order.email) return NextResponse.json({ ok: false, error: "Customer email is missing." }, { status: 400 });
      const sent = await sendEmail({
        to: order.email,
        subject: email.subject,
        text: email.text,
        html: email.html,
        from: email.from,
        replyTo: email.replyTo,
        tags: ["customer-delivered"],
      });
      if (!sent.ok) {
        return NextResponse.json({ ok: false, error: sent.error || "Unable to email customer." }, { status: 400 });
      }
      const updated = await updateOpsOrder(order.id, {
        delivered_at: order.delivered_at || new Date().toISOString(),
        delivered_notified_at: new Date().toISOString(),
        ops_status: "delivered",
      });
      await syncOpsOrderDealBestEffort(updated, "delivered");
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "mark_vendor_paid") {
      const updated = await updateOpsOrder(order.id, { ops_status: "vendor_paid" });
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "revise_sales_order") {
      const updated = await reviseSalesOrder(order.id, typeof body.reason === "string" ? body.reason : null);
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "archive_order" || action === "unarchive_order") {
      const updated = await setOpsOrderArchived(order.id, action === "archive_order");
      return NextResponse.json({ ok: true, order: updated });
    }

    if (action === "run_priority1_shadow_quote") {
      const result = await runShadowFreightQuotesForOrder({
        orderId: order.id,
        destinationZip: order.delivery_zip || "",
        destinationCity: order.delivery_city,
        destinationState: order.delivery_state,
        receivingAccess: order.receiving_access,
        accessorials: parseDestinationAccessorials(order),
        items: order.items.map((item) => ({ sku: item.product_id, quantity: item.quantity })),
        vendorId: typeof body.vendor_id === "string" ? body.vendor_id : order.vendor_id,
      });
      return NextResponse.json({ ok: true, priority1: result });
    }

    if (action === "ensure_tracking_link") {
      const updated = await ensureVendorTrackingToken(order.id);
      return NextResponse.json({
        ok: true,
        order: updated,
        trackingLink: updated.vendor_tracking_token ? vendorTrackingUrl(updated.vendor_tracking_token) : null,
      });
    }

    return NextResponse.json({ ok: false, error: "Unknown action." }, { status: 400 });
  } catch (error) {
    console.error("ops order action failed", error);
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "Action failed." },
      { status: 400 }
    );
  }
}
