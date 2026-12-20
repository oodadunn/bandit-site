import { NextRequest, NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getStumpSpool, getWireSku } from "@/lib/wire-catalog";
import { MIN_BUNDLES_PER_SKU, priceForQuantity } from "@/lib/pricing";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { BRAND } from "@/lib/brand";
import { syncLeadToAttio } from "@/lib/attio";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { buildQuoteNotificationEmail } from "@/lib/order-emails";
import { appendTaxExemptionToNotes, parseTaxExemption, type TaxExemptionInput } from "@/lib/tax-exemption";

type QuoteItemInput = { productId?: string; quantity?: number };

type QuoteBody = TaxExemptionInput & {
  customer_name?: string;
  company?: string;
  email?: string;
  phone?: string;
  delivery_address?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_zip?: string;
  equipment_make?: string;
  equipment_model?: string;
  customer_notes?: string;
  fulfillment?: "one_time" | "recurring";
  cadence?: string | null;
  custom_cadence?: string | null;
  items?: QuoteItemInput[];
};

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

function resolveProduct(productId: string) {
  const tie = getWireSku(productId);
  if (tie) {
    return {
      id: tie.sku,
      name: tie.name,
      gauge: tie.gauge,
      lengthFt: tie.lengthFt,
      packageLabel: `${tie.tiesPerBundle} ties / ${tie.weightLb} lb bundle`,
      gaylordQty: tie.bundlesPerGaylord,
      minQty: MIN_BUNDLES_PER_SKU,
    };
  }
  const spool = getStumpSpool(productId);
  if (spool) {
    return {
      id: spool.id,
      name: spool.name,
      gauge: spool.gauge,
      lengthFt: null as number | null,
      packageLabel: `~${spool.weightLb} lb spool`,
      gaylordQty: null as number | null,
      minQty: 1,
    };
  }
  return null;
}

export async function POST(request: NextRequest) {
  try {
    await ensurePublishedRetailRates();
    const body = (await request.json()) as QuoteBody;
    const required = [
      body.customer_name,
      body.company,
      body.email,
      body.delivery_address,
      body.delivery_city,
      body.delivery_state,
      body.delivery_zip,
    ];
    if (required.some((value) => !value?.trim()) || !body.items?.length) {
      return NextResponse.json({ error: "Please complete the required fields and add at least one item." }, { status: 400 });
    }

    const normalizedItems = body.items.map((item) => {
      const product = item.productId ? resolveProduct(item.productId) : null;
      const quantity = Math.floor(Number(item.quantity));
      if (!product || !Number.isFinite(quantity) || quantity < product.minQty || quantity > 999) {
        throw new Error("Invalid quote item");
      }
      const unitPrice = priceForQuantity(product.id, quantity, product.gaylordQty);
      const lineTotal = unitPrice == null ? 0 : Math.round(unitPrice * quantity * 100) / 100;
      return { product, quantity, unitPrice, lineTotal };
    });

    const productSubtotal = Math.round(normalizedItems.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
    const taxExemption = parseTaxExemption(body);
    const user = await getVerifiedUser(request);
    const email = body.email!.trim().toLowerCase();
    if (user?.email && user.email.toLowerCase() !== email) {
      return NextResponse.json({ error: "The quote email must match your signed-in email." }, { status: 400 });
    }

    const sb = getSupabaseAdmin();
    let orderId: string | null = null;
    let createdAt: string | null = null;

    const { data: order, error: orderError } = await sb
      .from("wire_orders")
      .insert({
        customer_id: user?.id ?? null,
        customer_name: body.customer_name!.trim(),
        company: body.company!.trim(),
        email,
        phone: body.phone?.trim() || null,
        delivery_address: body.delivery_address!.trim(),
        delivery_city: body.delivery_city!.trim(),
        delivery_state: body.delivery_state!.trim(),
        delivery_zip: body.delivery_zip!.trim(),
        equipment_make: body.equipment_make?.trim() || null,
        equipment_model: body.equipment_model?.trim() || null,
        customer_notes: appendTaxExemptionToNotes(
          [
            body.customer_notes?.trim(),
            body.fulfillment ? `Fulfillment: ${body.fulfillment}` : null,
            body.cadence ? `Cadence: ${body.cadence}${body.custom_cadence ? ` (${body.custom_cadence})` : ""}` : null,
          ].filter(Boolean).join("\n") || null,
          taxExemption
        ),
        product_subtotal: productSubtotal,
        freight_status: "quoted_separately",
      })
      .select("id, created_at")
      .single();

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
    }

    const summary = normalizedItems
      .map(({ product, quantity }) => `${quantity} x ${product.name} (${product.packageLabel})`)
      .join("\n");

    const { data: lead } = await sb.from("leads").insert({
      form_type: "wire_quote",
      name: body.customer_name,
      company: body.company,
      email,
      phone: body.phone,
      address: body.delivery_address,
      city: body.delivery_city,
      state: body.delivery_state,
      equipment_type: [body.equipment_make, body.equipment_model].filter(Boolean).join(" ") || null,
      product_type: "Bale wire",
      quantity: `${normalizedItems.reduce((sum, item) => sum + item.quantity, 0)} packages`,
      issue_description: appendTaxExemptionToNotes(
        `Wire quote ${orderId ?? "pending"}\n${summary}\nFulfillment: ${body.fulfillment ?? "one_time"}${body.cadence ? `\nCadence: ${body.cadence}` : ""}\nFreight: quoted separately${body.customer_notes ? `\nNotes: ${body.customer_notes}` : ""}`,
        taxExemption
      ),
    }).select("id").single();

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
        `Customer: ${body.customer_name} <${email}>`,
        `Company: ${body.company}`,
        body.phone ? `Phone: ${body.phone}` : null,
        `Ship to: ${[body.delivery_address, body.delivery_city, body.delivery_state, body.delivery_zip].filter(Boolean).join(", ")}`,
        body.equipment_make || body.equipment_model
          ? `Baler: ${[body.equipment_make, body.equipment_model].filter(Boolean).join(" ")}`
          : null,
        `Items:\n${summary}`,
        `Fulfillment: ${body.fulfillment ?? "one_time"}`,
        body.cadence ? `Cadence: ${body.cadence}${body.custom_cadence ? ` (${body.custom_cadence})` : ""}` : null,
        body.customer_notes ? `Notes: ${body.customer_notes}` : null,
      ],
    });
    try {
      await sendEmail({
        to: orderNotifyEmail(),
        subject: `Bandit Wire quote request: ${body.company || body.customer_name}`,
        text: notification.text,
        html: wrapEmailHtml("Quote request", `<pre style="white-space:pre-wrap;font-family:inherit;">${notification.text}</pre>`),
        tags: ["quote-request"],
      });
    } catch (error) {
      console.error("wire quote notification email failed", error);
    }

    try {
      await syncLeadToAttio({
        email,
        name: body.customer_name,
        phone: body.phone,
        companyName: body.company,
        note: {
          formType: "wire_quote",
          balerType: [body.equipment_make, body.equipment_model].filter(Boolean).join(" ") || null,
          wireSpecs: summary,
          quantity: `${normalizedItems.reduce((sum, item) => sum + item.quantity, 0)} packages`,
          notes: body.customer_notes || null,
          taxExemption,
          customerName: body.customer_name,
          customerEmail: email,
          companyName: body.company,
          phone: body.phone,
          city: body.delivery_city,
          state: body.delivery_state,
        },
      });
    } catch (error) {
      console.error("Attio wire quote sync failed", error);
    }

    return NextResponse.json({ ok: true, order_id: orderId ?? lead?.id ?? null, created_at: createdAt });
  } catch (error) {
    console.error("wire quote request failed", error);
    return NextResponse.json({ error: "Invalid quote request." }, { status: 400 });
  }
}

export async function GET(request: NextRequest) {
  const user = await getVerifiedUser(request);
  if (!user?.email) return NextResponse.json({ error: "Sign in required." }, { status: 401 });

  try {
    const sb = getSupabaseAdmin();
    const columns = "id, created_at, status, product_subtotal, freight_status, delivery_address, delivery_city, delivery_state, delivery_zip, equipment_make, equipment_model, wire_order_items(id, product_id, product_name, package_label, unit_price, quantity, line_total)";
    const [{ data: accountOrders }, { data: emailOrders }] = await Promise.all([
      sb.from("wire_orders").select(columns).eq("customer_id", user.id),
      sb.from("wire_orders").select(columns).eq("email", user.email.toLowerCase()),
    ]);
    const merged = [...(accountOrders ?? []), ...(emailOrders ?? [])];
    const unique = Array.from(new Map(merged.map((row) => [row.id, row])).values());
    return NextResponse.json({ orders: unique });
  } catch (error) {
    console.error("wire quote history failed", error);
    return NextResponse.json({ orders: [] });
  }
}
