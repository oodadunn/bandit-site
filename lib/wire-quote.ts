import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getQuoteProduct } from "@/lib/quote-products";
import { lineTotalForQuantity, priceForQuantity } from "@/lib/pricing";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { BRAND } from "@/lib/brand";
import { syncLeadToAttio } from "@/lib/attio";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { buildQuoteNotificationEmail } from "@/lib/order-emails";
import { appendTaxExemptionToNotes, parseTaxExemption, type TaxExemptionInput } from "@/lib/tax-exemption";
import { getOpsOrder, isOrderOpsDbConfigured, updateOpsOrder, upsertOpsFromQuote } from "@/lib/order-to-cash";
import { syncOpsOrderDealBestEffort } from "@/lib/attio-order-sync";
import { buildVendorFreightRequestDraft } from "@/lib/order-to-cash-emails";
import { randomUUID } from "crypto";
import { appendSmsOptInToNotes, parseSmsOptIn } from "@/lib/sms-compliance";
import {
  formatDestinationAccessorialsNote,
  parseDestinationAccessorials,
  type DestinationAccessorials,
} from "@/lib/freight/accessorials";
import { runShadowFreightQuotesBestEffort } from "@/lib/freight/shadow-quotes";

export type QuoteItemInput = { productId?: string; sku?: string; quantity?: number };

export type ReceivingAccess = "commercial_dock" | "liftgate";

export type WireQuoteBody = TaxExemptionInput & {
  customer_name?: string;
  name?: string;
  company?: string;
  email?: string;
  phone?: string;
  delivery_address?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_zip?: string;
  zip?: string;
  receiving?: string;
  receiving_access?: string;
  dock_or_liftgate?: string;
  residential_delivery?: boolean | string | null;
  limited_access?: boolean | string | null;
  delivery_appointment?: boolean | string | null;
  inside_delivery?: boolean | string | null;
  equipment_make?: string;
  equipment_model?: string;
  customer_notes?: string;
  notes?: string;
  fulfillment?: "one_time" | "recurring";
  cadence?: string | null;
  custom_cadence?: string | null;
  customCadence?: string | null;
  items?: QuoteItemInput[];
  sms_opt_in?: boolean | string | null;
};

export type WireQuoteSubmitResult =
  | { ok: true; order_id: string | null; created_at: string | null }
  | { ok: false; status: number; error: string };

function resolveProduct(productId: string) {
  const product = getQuoteProduct(productId);
  if (!product) return null;
  return {
    id: product.id,
    name: product.name,
    gauge: product.gauge,
    lengthFt: product.lengthFt,
    packageLabel: product.packageLabel,
    gaylordQty: product.gaylordQty,
    minQty: product.minQty,
  };
}

export function parseReceivingAccess(value: unknown): ReceivingAccess | null {
  if (typeof value !== "string") return null;
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (["commercial_dock", "dock", "dock_high", "commercial"].includes(normalized)) {
    return "commercial_dock";
  }
  if (["liftgate", "lift_gate", "needs_liftgate"].includes(normalized)) {
    return "liftgate";
  }
  return null;
}

export function receivingAccessLabel(value: ReceivingAccess | null): string {
  if (value === "liftgate") return "Liftgate needed";
  if (value === "commercial_dock") return "Commercial dock";
  return "Receiving access not specified";
}

const QUOTE_CADENCE_LABELS: Record<string, string> = {
  one_time: "One-time",
  onetime: "One-time",
  recurring: "Recurring",
  bi_weekly: "Bi-weekly",
  biweekly: "Bi-weekly",
  monthly: "Monthly",
  quarterly: "Quarterly",
  custom: "Custom",
};

export function formatQuoteCadenceLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const key = trimmed.toLowerCase().replace(/[\s-]+/g, "_");
  if (QUOTE_CADENCE_LABELS[key]) return QUOTE_CADENCE_LABELS[key];
  return trimmed
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join("-");
}

export function buildCustomerQuoteConfirmationEmail(input: {
  customerName: string;
  company: string;
  zip: string;
  receiving: ReceivingAccess | null;
  accessorials?: DestinationAccessorials | null;
  summary: string;
  fulfillment: string;
  cadence?: string | null;
  orderId: string | null;
}): {
  subject: string;
  text: string;
  htmlBody: string;
  cards: Array<{ title: string; rows: Array<{ label: string; value: string | null | undefined }> }>;
} {
  const receiving = receivingAccessLabel(input.receiving);
  const accessorialNote = formatDestinationAccessorialsNote(input.accessorials ?? parseDestinationAccessorials({}));
  const fulfillment = formatQuoteCadenceLabel(input.fulfillment) || input.fulfillment;
  const cadence = formatQuoteCadenceLabel(input.cadence);
  const lines = [
    `Hi ${input.customerName || input.company},`,
    "",
    "Thanks for requesting a delivered quote from Bandit Wire. We received your freight-included request and will confirm the delivered total right away.",
    "",
    "Single-loop wire ships via LTL freight. We quote exact delivered freight to your loading dock — or with liftgate delivery if you don't have a dock or forklift — so you never overpay on shipping.",
    "",
    `Company: ${input.company}`,
    `Ship-to ZIP: ${input.zip}`,
    `Receiving: ${receiving}`,
    accessorialNote,
    `Items:\n${input.summary}`,
    `Fulfillment: ${fulfillment}`,
    cadence ? `Cadence: ${cadence}` : null,
    input.orderId ? `Request ID: ${input.orderId}` : null,
    "",
    "Published bundle, pallet, carton, skid, and spool prices are the wire subtotal before freight, except 24-spool truckload stem pricing marked delivered. No payment is due until you approve the delivered quote.",
    "",
    `Questions? Call ${BRAND.phoneDisplay} or reply to ${BRAND.email}.`,
  ].filter((line) => line !== null);

  const text = lines.join("\n");
  const htmlBody = `<p>${lines
    .filter((line) => line !== "")
    .map((line) => String(line).replace(/\n/g, "<br/>"))
    .join("</p><p>")}</p>`;

  return {
    subject: "Bandit Wire received your freight-included quote request",
    text,
    htmlBody,
    cards: [
      {
        title: "Quote request",
        rows: [
          { label: "Company", value: input.company },
          { label: "Ship-to ZIP", value: input.zip },
          { label: "Receiving", value: receiving },
          { label: "Delivery accessorials", value: accessorialNote?.replace(/^Delivery accessorials:\s*/, "") ?? null },
          { label: "Fulfillment", value: fulfillment },
          { label: "Cadence", value: cadence },
          { label: "Request ID", value: input.orderId },
        ],
      },
      {
        title: "Wire",
        rows: input.summary.split("\n").filter(Boolean).map((line, index) => ({
          label: `Item ${index + 1}`,
          value: line,
        })),
      },
    ],
  };
}

async function getVerifiedUser(request: NextRequest) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token) return null;
  try {
    const { data, error } = await getSupabaseAdmin().auth.getUser(token);
    return error ? null : data.user;
  } catch {
    return null;
  }
}

export async function submitWireQuote(
  request: NextRequest,
  body: WireQuoteBody,
  options: { requireFullAddress?: boolean; requireReceiving?: boolean } = {}
): Promise<WireQuoteSubmitResult> {
  await ensurePublishedRetailRates();

  const customerName = (body.customer_name || body.name || "").trim();
  const company = (body.company || "").trim();
  const emailRaw = (body.email || "").trim();
  const zip = (body.delivery_zip || body.zip || "").trim();
  const address = (body.delivery_address || "").trim();
  const city = (body.delivery_city || "").trim();
  const state = (body.delivery_state || "").trim();
  const receiving = parseReceivingAccess(body.receiving_access || body.receiving || body.dock_or_liftgate);
  const accessorials = parseDestinationAccessorials(body);
  const accessorialNote = formatDestinationAccessorialsNote(accessorials);
  const smsOptIn = parseSmsOptIn(body.sms_opt_in);
  const notes = appendSmsOptInToNotes((body.customer_notes || body.notes || "").trim(), smsOptIn);
  const customCadence = body.custom_cadence || body.customCadence || null;
  const requireFullAddress = options.requireFullAddress ?? false;
  const requireReceiving = options.requireReceiving ?? false;

  const missing: string[] = [];
  if (!body.items?.length) missing.push("at least one wire SKU");
  if (!customerName) missing.push("a contact name");
  if (!company) missing.push("a company name");
  if (!emailRaw || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) missing.push("a valid email");
  if (requireFullAddress && !address) missing.push("a street address");
  if (requireFullAddress && !city) missing.push("a city");
  if (requireFullAddress && !state) missing.push("a state");
  if (!zip) missing.push("a shipping ZIP");
  if (missing.length) {
    return { ok: false, status: 400, error: `Please complete ${missing.join(", ")}.` };
  }
  if (requireReceiving && !receiving) {
    return { ok: false, status: 400, error: "Please tell us whether the site has a commercial dock or needs a liftgate." };
  }

  let normalizedItems: Array<{
    product: NonNullable<ReturnType<typeof resolveProduct>>;
    quantity: number;
    unitPrice: number | null;
    lineTotal: number;
  }>;
  try {
    normalizedItems = (body.items ?? []).map((item) => {
      const productId = (item.productId || item.sku || "").trim();
      const product = productId ? resolveProduct(productId) : null;
      const quantity = Math.floor(Number(item.quantity));
      if (!product || !Number.isFinite(quantity) || quantity < product.minQty || quantity > 999) {
        throw new Error("Invalid quote item");
      }
      const unitPrice = priceForQuantity(product.id, quantity, product.gaylordQty);
      const pricedTotal = lineTotalForQuantity(product.id, quantity, product.gaylordQty);
      const lineTotal = pricedTotal == null ? 0 : pricedTotal;
      return { product, quantity, unitPrice, lineTotal };
    });
  } catch {
    return { ok: false, status: 400, error: "Invalid quote request." };
  }

  const productSubtotal = Math.round(normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
  const taxExemption = parseTaxExemption(body);
  const user = await getVerifiedUser(request);
  const email = emailRaw.toLowerCase();
  if (user?.email && user.email.toLowerCase() !== email) {
    return { ok: false, status: 400, error: "The quote email must match your signed-in email." };
  }

  const shipAddress = address || `ZIP ${zip}`;
  const shipCity = city || "To be confirmed";
  const shipState = state || "US";
  const receivingNote = receiving ? `Receiving: ${receivingAccessLabel(receiving)}` : null;

  const sb = getSupabaseAdmin();
  let orderId: string | null = null;
  let createdAt: string | null = null;

  const orderInsert = {
    customer_id: user?.id ?? null,
    customer_name: customerName,
    company,
    email,
    phone: body.phone?.trim() || null,
    delivery_address: shipAddress,
    delivery_city: shipCity,
    delivery_state: shipState,
    delivery_zip: zip,
    residential_delivery: accessorials.residential_delivery,
    limited_access: accessorials.limited_access,
    delivery_appointment: accessorials.delivery_appointment,
    inside_delivery: accessorials.inside_delivery,
    equipment_make: body.equipment_make?.trim() || null,
    equipment_model: body.equipment_model?.trim() || null,
    customer_notes: appendTaxExemptionToNotes(
      [
        notes || null,
        receivingNote,
        accessorialNote,
        body.fulfillment ? `Fulfillment: ${body.fulfillment}` : null,
        body.cadence ? `Cadence: ${body.cadence}${customCadence ? ` (${customCadence})` : ""}` : null,
      ]
        .filter(Boolean)
        .join("\n") || null,
      taxExemption
    ),
    product_subtotal: productSubtotal,
    freight_status: "quoted_separately",
  };

  let { data: order, error: orderError } = await sb
    .from("wire_orders")
    .insert(orderInsert)
    .select("id, created_at")
    .single();

  if (orderError && /residential_delivery|limited_access|delivery_appointment|inside_delivery/i.test(orderError.message || "")) {
    const {
      residential_delivery: _residential,
      limited_access: _limited,
      delivery_appointment: _appointment,
      inside_delivery: _inside,
      ...legacyInsert
    } = orderInsert;
    ({ data: order, error: orderError } = await sb.from("wire_orders").insert(legacyInsert).select("id, created_at").single());
  }

  if (!orderError && order) {
    orderId = order.id;
    createdAt = order.created_at;
    const { error: itemError } = await sb.from("wire_order_items").insert(
      normalizedItems.map(({ product, quantity, unitPrice, lineTotal }) => ({
        order_id: order.id,
        product_id: product.id,
        product_name: product.name,
        gauge: product.gauge,
        length_ft: product.lengthFt,
        package_label: product.packageLabel,
        unit_price: unitPrice ?? 0,
        quantity,
        line_total: lineTotal,
      }))
    );
    if (itemError) {
      console.error("wire order item insert failed", itemError);
    }
  } else if (orderError) {
    console.error("wire order insert failed", orderError);
    if (!isOrderOpsDbConfigured()) {
      orderId = randomUUID();
      createdAt = new Date().toISOString();
    }
  }

  if (orderId) {
    try {
      const ops = await upsertOpsFromQuote({
        orderId,
        createdAt,
        customer_name: customerName,
        company,
        email,
        phone: body.phone?.trim() || null,
        delivery_address: shipAddress,
        delivery_city: shipCity,
        delivery_state: shipState,
        delivery_zip: zip,
        receiving_access: receiving,
        residential_delivery: accessorials.residential_delivery,
        limited_access: accessorials.limited_access,
        delivery_appointment: accessorials.delivery_appointment,
        inside_delivery: accessorials.inside_delivery,
        equipment_make: body.equipment_make?.trim() || null,
        equipment_model: body.equipment_model?.trim() || null,
        customer_notes: notes || null,
        product_subtotal: productSubtotal,
        items: normalizedItems.map(({ product, quantity, unitPrice, lineTotal }) => ({
          product_id: product.id,
          product_name: product.name,
          gauge: product.gauge,
          length_ft: product.lengthFt,
          package_label: product.packageLabel,
          unit_price: unitPrice ?? 0,
          quantity,
          line_total: lineTotal,
        })),
      });
      const draft = buildVendorFreightRequestDraft(ops);
      await updateOpsOrder(ops.id, {
        vendor_freight_email_subject: draft.subject,
        vendor_freight_email_body: draft.text,
        ops_status: "quote_requested",
      });
    } catch (error) {
      console.error("order-to-cash quote seed failed", error);
    }
  }

  const summary = normalizedItems
    .map(({ product, quantity }) => `${quantity} x ${product.name} (${product.packageLabel})`)
    .join("\n");

  const { data: lead } = await sb
    .from("leads")
    .insert({
      form_type: "wire_quote",
      name: customerName,
      company,
      email,
      phone: body.phone,
      address: shipAddress,
      city: shipCity,
      state: shipState,
      equipment_type: [body.equipment_make, body.equipment_model].filter(Boolean).join(" ") || null,
      product_type: "Bale wire",
      quantity: `${normalizedItems.reduce((sum, item) => sum + item.quantity, 0)} packages`,
      issue_description: appendSmsOptInToNotes(
        appendTaxExemptionToNotes(
          `Wire quote ${orderId ?? "pending"}\n${summary}\nFulfillment: ${body.fulfillment ?? "one_time"}${body.cadence ? `\nCadence: ${body.cadence}` : ""}\nZIP: ${zip}${receivingNote ? `\n${receivingNote}` : ""}${accessorialNote ? `\n${accessorialNote}` : ""}\nFreight: quoted separately${notes ? `\nNotes: ${notes}` : ""}`,
          taxExemption
        ),
        smsOptIn
      ),
    })
    .select("id")
    .single();

  const webhookUrl = process.env.N8N_LEAD_WEBHOOK_URL;
  if (webhookUrl) {
    try {
      await fetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          form_type: "wire_quote",
          order_id: orderId,
          lead_id: lead?.id ?? null,
          email,
          product_subtotal: productSubtotal,
          fulfillment: body.fulfillment ?? "one_time",
          cadence: body.cadence ?? null,
          receiving: receiving,
          residential_delivery: accessorials.residential_delivery,
          limited_access: accessorials.limited_access,
          delivery_appointment: accessorials.delivery_appointment,
          inside_delivery: accessorials.inside_delivery,
          sms_opt_in: smsOptIn,
          source: BRAND.domain,
          items: normalizedItems.map(({ product, quantity, unitPrice }) => ({
            product_id: product.id,
            name: product.name,
            quantity,
            unit_price: unitPrice,
          })),
        }),
      });
    } catch (error) {
      console.error("wire quote webhook failed", error);
    }
  }

  const notification = buildQuoteNotificationEmail({
    title: "New Bandit Wire quote request",
    taxExemption,
    lines: [
      `Quote / order id: ${orderId ?? lead?.id ?? "pending"}`,
      `Customer: ${customerName} <${email}>`,
      `Company: ${company}`,
      body.phone ? `Phone: ${body.phone}` : null,
      `Ship to: ${[shipAddress, shipCity, shipState, zip].filter(Boolean).join(", ")}`,
      receivingNote,
      accessorialNote,
      body.equipment_make || body.equipment_model
        ? `Baler: ${[body.equipment_make, body.equipment_model].filter(Boolean).join(" ")}`
        : null,
      `Items:\n${summary}`,
      `Fulfillment: ${body.fulfillment ?? "one_time"}`,
      body.cadence ? `Cadence: ${body.cadence}${customCadence ? ` (${customCadence})` : ""}` : null,
      notes ? `Notes: ${notes}` : null,
      `SMS opt-in: ${smsOptIn ? "yes" : "no"}`,
    ],
  });
  try {
    await sendEmail({
      to: orderNotifyEmail(),
      subject: `Bandit Wire quote request: ${company || customerName}`,
      text: notification.text,
      html: wrapEmailHtml("Quote request", `<p>A freight-included quote request is ready in Order-to-Cash.</p>`, {
        items: normalizedItems.map(({ product }) => ({ sku: product.id, name: product.name, package_label: product.packageLabel })),
        cards: [
          {
            title: "Request",
            rows: [
              { label: "Quote / order id", value: orderId ?? lead?.id ?? "pending" },
              { label: "Customer", value: `${customerName} <${email}>` },
              { label: "Company", value: company },
              { label: "Phone", value: body.phone },
              { label: "Ship to", value: [shipAddress, shipCity, shipState, zip].filter(Boolean).join(", ") },
              { label: "Receiving", value: receivingNote },
              { label: "Delivery accessorials", value: accessorialNote },
              { label: "Fulfillment", value: body.fulfillment ?? "one_time" },
            ],
          },
        ],
        cta: { href: `${process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || "https://www.banditwire.com"}/admin/orders`, label: "Open Order-to-Cash" },
      }),
      tags: ["quote-request"],
    });
  } catch (error) {
    console.error("wire quote notification email failed", error);
  }

  const confirmation = buildCustomerQuoteConfirmationEmail({
    customerName,
    company,
    zip,
    receiving,
    accessorials,
    summary,
    fulfillment: body.fulfillment ?? "one_time",
    cadence: body.cadence,
    orderId: orderId ?? lead?.id ?? null,
  });
  try {
    await sendEmail({
      to: email,
      subject: confirmation.subject,
      text: confirmation.text,
      html: wrapEmailHtml("Quote request received", confirmation.htmlBody, {
        items: normalizedItems.map(({ product }) => ({ sku: product.id, name: product.name, package_label: product.packageLabel })),
        cards: confirmation.cards,
      }),
      tags: ["quote-confirmation"],
      from: "Bandit Wire Orders <orders@banditwire.com>",
      replyTo: "jason@banditwire.com",
    });
  } catch (error) {
    console.error("wire quote confirmation email failed", error);
  }

  try {
    await syncLeadToAttio({
      email,
      name: customerName,
      phone: body.phone,
      companyName: company,
      note: {
        formType: "wire_quote",
        balerType: [body.equipment_make, body.equipment_model].filter(Boolean).join(" ") || null,
        wireSpecs: summary,
        quantity: `${normalizedItems.reduce((sum, item) => sum + item.quantity, 0)} packages`,
        notes: [notes || null, receivingNote, accessorialNote, `ZIP ${zip}`].filter(Boolean).join(" · ") || null,
        taxExemption,
        customerName,
        customerEmail: email,
        companyName: company,
        phone: body.phone,
        city: shipCity,
        state: shipState,
      },
    });
  } catch (error) {
    console.error("Attio wire quote sync failed", error);
  }

  if (orderId) {
    void runShadowFreightQuotesBestEffort({
      orderId,
      destinationZip: zip,
      destinationCity: city || null,
      destinationState: state || null,
      receivingAccess: receiving,
      accessorials,
      items: normalizedItems.map(({ product, quantity }) => ({ sku: product.id, quantity })),
    });
    try {
      const ops = await getOpsOrder(orderId);
      await syncOpsOrderDealBestEffort(
        ops ?? {
          id: orderId,
          sales_order_number: null,
          company,
          customer_name: customerName,
          email,
          phone: body.phone?.trim() || null,
          product_subtotal: productSubtotal,
          customer_delivered_total_cents: null,
          ops_status: "quote_requested",
          attio_deal_id: null,
          sales_order_signed_by_name: null,
          sales_order_signed_by_title: null,
          carrier_name: null,
          pro_bol_number: null,
        },
        null
      );
    } catch (error) {
      console.error("Attio wire quote deal sync failed", error);
    }
  }

  return { ok: true, order_id: orderId ?? lead?.id ?? null, created_at: createdAt };
}

export async function listWireQuotesForUser(request: NextRequest) {
  const user = await getVerifiedUser(request);
  if (!user?.email) return { ok: false as const, status: 401, error: "Sign in required." };

  try {
    const { linkWireOrdersToCustomer } = await import("@/lib/account-auth");
    await linkWireOrdersToCustomer(user.id, user.email);
    const sb = getSupabaseAdmin();
    const columns =
      "id, created_at, status, ops_status, sales_order_number, customer_name, company, email, phone, product_subtotal, freight_status, delivery_address, delivery_city, delivery_state, delivery_zip, receiving_access, residential_delivery, limited_access, delivery_appointment, inside_delivery, equipment_make, equipment_model, carrier_name, pro_bol_number, tracking_url, pickup_date, estimated_delivery_date, delivered_at, shipped_notified_at, customer_delivered_total_cents, sales_order_signed_at, paid_at, wire_order_items(id, product_id, product_name, package_label, unit_price, quantity, line_total)";
    const [{ data: accountOrders }, { data: emailOrders }] = await Promise.all([
      sb.from("wire_orders").select(columns).eq("customer_id", user.id),
      sb.from("wire_orders").select(columns).eq("email", user.email.toLowerCase()),
    ]);
    const merged = [...(accountOrders ?? []), ...(emailOrders ?? [])];
    const unique = Array.from(new Map(merged.map((row) => [row.id, row])).values());
    return { ok: true as const, orders: unique };
  } catch (error) {
    console.error("wire quote history failed", error);
    return { ok: true as const, orders: [] };
  }
}
