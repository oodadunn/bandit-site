/**
 * Order-to-Cash operations store.
 * Vendor identity, wholesale cost, and margin stay on the server.
 * Customer pages and emails receive only the public sales-order view.
 */
import { randomBytes, randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_FREIGHT_MARKUP_MODE,
  customerTotalFromQuoteMath,
  normalizeFreightMarkupMode,
  retailFromCostCents,
  type FreightMarkupMode,
} from "@/lib/quote-math";
import { publicBanditSku } from "@/lib/bandit-sku";
export type ReceivingAccess = "commercial_dock" | "liftgate";
export type { FreightMarkupMode };

function receivingAccessLabel(value: ReceivingAccess | null): string {
  if (value === "liftgate") return "Liftgate needed";
  if (value === "commercial_dock") return "Commercial dock";
  return "Receiving access not specified";
}

export const OPS_STATUSES = [
  "quote_requested",
  "vendor_freight_requested",
  "vendor_quoted",
  "customer_quoted",
  "sales_order_signed",
  "po_issued",
  "paid",
  "in_transit",
  "delivered",
  "vendor_paid",
] as const;

export type OpsStatus = (typeof OPS_STATUSES)[number];

export const DEFAULT_TARGET_MARGIN_PCT = 25;
export const DEFAULT_PAYMENT_TERMS = "Due Upon Acceptance (Card / ACH)";
export const DEFAULT_VENDOR_EMAIL = "Amanda@americanbaling.com";
export const DEFAULT_VENDOR_NAME = "American Baling Products";

export type WireOrderItemRecord = {
  id: string;
  order_id: string;
  product_id: string;
  product_name: string;
  gauge: string | null;
  length_ft: number | null;
  package_label: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
};

export type WireOpsOrder = {
  id: string;
  created_at: string;
  updated_at: string;
  status: string | null;
  ops_status: OpsStatus;
  customer_id: string | null;
  customer_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_zip: string | null;
  receiving_access: ReceivingAccess | null;
  residential_delivery: boolean;
  limited_access: boolean;
  delivery_appointment: boolean;
  inside_delivery: boolean;
  equipment_make: string | null;
  equipment_model: string | null;
  customer_notes: string | null;
  product_subtotal: number | null;
  freight_status: string | null;
  vendor_id: string | null;
  vendor_freight_requested_at: string | null;
  vendor_wire_cost_cents: number | null;
  vendor_freight_cost_cents: number | null;
  vendor_delivered_cost_cents: number | null;
  vendor_quote_notes: string | null;
  vendor_quoted_at: string | null;
  vendor_freight_email_subject: string | null;
  vendor_freight_email_body: string | null;
  target_margin_pct: number;
  freight_markup_mode: FreightMarkupMode;
  customer_delivered_total_cents: number | null;
  customer_total_override: boolean;
  customer_quote_sent_at: string | null;
  sales_order_number: string | null;
  sales_order_token: string | null;
  sales_order_signed_by_name: string | null;
  sales_order_signed_by_title: string | null;
  sales_order_signed_at: string | null;
  sales_order_signature_ip: string | null;
  payment_terms: string;
  stripe_invoice_id: string | null;
  stripe_invoice_url: string | null;
  stripe_payment_status: string | null;
  stripe_payment_intent_id: string | null;
  stripe_customer_id: string | null;
  stripe_payment_method_type: string | null;
  paid_at: string | null;
  vendor_purchase_order_id: string | null;
  carrier_name: string | null;
  pro_bol_number: string | null;
  pickup_date: string | null;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  shipped_notified_at: string | null;
  delivered_notified_at: string | null;
  logistics_notes: string | null;
  tracking_url: string | null;
  vendor_tracking_token: string | null;
  vendor_tracking_token_expires_at: string | null;
  archived_at: string | null;
  attio_deal_id: string | null;
  items: WireOrderItemRecord[];
};

export type CustomerSalesOrderView = {
  sales_order_number: string | null;
  ops_status: OpsStatus;
  customer_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_zip: string | null;
  receiving_label: string;
  customer_notes: string | null;
  tax_exempt_note: string | null;
  payment_terms: string;
  customer_delivered_total_cents: number | null;
  signed: boolean;
  sales_order_signed_by_name: string | null;
  sales_order_signed_by_title: string | null;
  sales_order_signed_at: string | null;
  sales_order_signature_ip: string | null;
  stripe_invoice_url: string | null;
  stripe_payment_status: string | null;
  stripe_payment_method_type: string | null;
  paid: boolean;
  payment_processing: boolean;
  payment_required: boolean;
  carrier_name: string | null;
  pro_bol_number: string | null;
  estimated_delivery_date: string | null;
  items: Array<{
    product_id: string;
    product_name: string;
    gauge: string | null;
    length_ft: number | null;
    package_label: string | null;
    quantity: number;
  }>;
};

export type QuoteOpsSeed = {
  orderId: string;
  createdAt?: string | null;
  customer_name: string;
  company: string;
  email: string;
  phone?: string | null;
  delivery_address: string;
  delivery_city: string;
  delivery_state: string;
  delivery_zip: string;
  receiving_access?: ReceivingAccess | null;
  residential_delivery?: boolean;
  limited_access?: boolean;
  delivery_appointment?: boolean;
  inside_delivery?: boolean;
  equipment_make?: string | null;
  equipment_model?: string | null;
  customer_notes?: string | null;
  product_subtotal?: number | null;
  items: Array<{
    product_id: string;
    product_name: string;
    gauge?: string | number | null;
    length_ft?: number | null;
    package_label?: string | null;
    unit_price?: number | null;
    quantity: number;
    line_total?: number | null;
  }>;
};

export type WireOrderActivity = {
  id: string;
  order_id: string;
  created_at: string;
  actor: string;
  action: string;
  detail: string | null;
  metadata: Record<string, unknown>;
};

type MemoryDb = {
  orders: WireOpsOrder[];
  sequences: Record<number, number>;
  activity: WireOrderActivity[];
  forceMemory: boolean;
};

const globalStore = globalThis as typeof globalThis & { __banditOrderToCash?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditOrderToCash) {
    globalStore.__banditOrderToCash = { orders: [], sequences: {}, activity: [], forceMemory: false };
  }
  return globalStore.__banditOrderToCash;
}

export function enableMemoryOrderOpsStore(): void {
  memoryDb().forceMemory = true;
}

export function resetOrderOpsStoreForTests(): void {
  globalStore.__banditOrderToCash = undefined;
  enableMemoryOrderOpsStore();
}

export function isOrderOpsDbConfigured(): boolean {
  if (memoryDb().forceMemory) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isOrderOpsDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function isOpsStatus(value: unknown): value is OpsStatus {
  return typeof value === "string" && (OPS_STATUSES as readonly string[]).includes(value);
}

export function customerDeliveredTotalCents(
  vendorDeliveredCostCents: number,
  marginPct = DEFAULT_TARGET_MARGIN_PCT
): number {
  return retailFromCostCents(vendorDeliveredCostCents, marginPct);
}

export function isNetTermsPayment(paymentTerms: string | null | undefined): boolean {
  return /\bnet\s*\d+/i.test(paymentTerms || "");
}

export function salesOrderPaymentRequired(order: {
  payment_terms?: string | null;
  paid_at?: string | null;
  ops_status?: string | null;
  stripe_payment_status?: string | null;
}): boolean {
  if (order.paid_at || order.ops_status === "paid" || order.stripe_payment_status === "paid") return false;
  if (isNetTermsPayment(order.payment_terms)) return false;
  return true;
}

export function salesOrderPaymentProcessing(order: {
  paid_at?: string | null;
  ops_status?: string | null;
  stripe_payment_status?: string | null;
}): boolean {
  if (order.paid_at || order.ops_status === "paid" || order.stripe_payment_status === "paid") return false;
  return order.stripe_payment_status === "processing" || order.stripe_payment_status === "requires_action";
}

export function vendorDeliveredCostCents(input: {
  vendor_wire_cost_cents?: number | null;
  vendor_freight_cost_cents?: number | null;
  vendor_delivered_cost_cents?: number | null;
}): number | null {
  if (input.vendor_delivered_cost_cents != null && Number.isFinite(input.vendor_delivered_cost_cents)) {
    return Math.max(0, Math.round(input.vendor_delivered_cost_cents));
  }
  const wire = input.vendor_wire_cost_cents;
  const freight = input.vendor_freight_cost_cents;
  if (wire == null && freight == null) return null;
  return Math.max(0, Math.round(wire ?? 0) + Math.round(freight ?? 0));
}

export function generateSalesOrderToken(): string {
  return randomBytes(32).toString("base64url");
}

export function formatSalesOrderNumber(year: number, sequence: number): string {
  return `SO-${year}-${String(sequence).padStart(4, "0")}`;
}

export function parseSalesOrderNumber(value: string): { year: number; sequence: number } | null {
  const match = /^SO-(\d{4})-(\d{4})$/.exec(value.trim());
  if (!match) return null;
  return { year: Number(match[1]), sequence: Number(match[2]) };
}

const STATUS_RANK: Record<OpsStatus, number> = {
  quote_requested: 1,
  vendor_freight_requested: 2,
  vendor_quoted: 3,
  customer_quoted: 4,
  sales_order_signed: 5,
  po_issued: 6,
  paid: 7,
  in_transit: 8,
  delivered: 9,
  vendor_paid: 10,
};

export function canAdvanceOpsStatus(current: OpsStatus, next: OpsStatus): boolean {
  if (current === next) return true;
  if (current === "sales_order_signed" && (next === "paid" || next === "po_issued")) return true;
  if (current === "po_issued" && next === "paid") return true;
  if (current === "paid" && (next === "po_issued" || next === "in_transit")) return true;
  return STATUS_RANK[next] >= STATUS_RANK[current];
}

export function advanceOpsStatus(current: OpsStatus, next: OpsStatus): OpsStatus {
  return canAdvanceOpsStatus(current, next) ? (STATUS_RANK[next] >= STATUS_RANK[current] ? next : current) : current;
}

const CUSTOMER_LEAK_PATTERN =
  /oodaloli|american baling|amanda@americanbaling|wholesale|target_margin|vendor_delivered|vendor_wire_cost|vendor_freight_cost|\/lb|per[- ]pound|25%\s*margin|\b\d{3,5}(?:GV|BA|HT)\d{2,3}\b/i;

export function customerFacingTextLeaks(value: string): boolean {
  return CUSTOMER_LEAK_PATTERN.test(value);
}

export function taxExemptNoteFromCustomerNotes(notes: string | null | undefined): string | null {
  if (!notes) return null;
  if (/tax[- ]exempt/i.test(notes)) {
    return "Tax-exempt purchase noted. Please reply with a PDF exemption or resale certificate if you have not already sent one.";
  }
  return null;
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asDate(value: unknown): string | null {
  if (!value) return null;
  return String(value).slice(0, 10);
}

function mapItem(row: Record<string, unknown>, orderId: string): WireOrderItemRecord {
  return {
    id: String(row.id ?? randomUUID()),
    order_id: String(row.order_id ?? orderId),
    product_id: String(row.product_id ?? ""),
    product_name: String(row.product_name ?? ""),
    gauge: row.gauge == null ? null : String(row.gauge),
    length_ft: asNumber(row.length_ft),
    package_label: row.package_label == null ? null : String(row.package_label),
    unit_price: Number(row.unit_price ?? 0),
    quantity: Number(row.quantity ?? 0),
    line_total: Number(row.line_total ?? 0),
  };
}

function mapOrder(row: Record<string, unknown>, items: WireOrderItemRecord[] = []): WireOpsOrder {
  const receiving = row.receiving_access === "liftgate" || row.receiving_access === "commercial_dock"
    ? row.receiving_access
    : null;
  return {
    id: String(row.id),
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? row.created_at ?? new Date().toISOString()),
    status: row.status == null ? null : String(row.status),
    ops_status: isOpsStatus(row.ops_status) ? row.ops_status : "quote_requested",
    customer_id: row.customer_id ? String(row.customer_id) : null,
    customer_name: row.customer_name == null ? null : String(row.customer_name),
    company: row.company == null ? null : String(row.company),
    email: row.email == null ? null : String(row.email),
    phone: row.phone == null ? null : String(row.phone),
    delivery_address: row.delivery_address == null ? null : String(row.delivery_address),
    delivery_city: row.delivery_city == null ? null : String(row.delivery_city),
    delivery_state: row.delivery_state == null ? null : String(row.delivery_state),
    delivery_zip: row.delivery_zip == null ? null : String(row.delivery_zip),
    receiving_access: receiving,
    residential_delivery: Boolean(row.residential_delivery),
    limited_access: Boolean(row.limited_access),
    delivery_appointment: Boolean(row.delivery_appointment),
    inside_delivery: Boolean(row.inside_delivery),
    equipment_make: row.equipment_make == null ? null : String(row.equipment_make),
    equipment_model: row.equipment_model == null ? null : String(row.equipment_model),
    customer_notes: row.customer_notes == null ? null : String(row.customer_notes),
    product_subtotal: asNumber(row.product_subtotal),
    freight_status: row.freight_status == null ? null : String(row.freight_status),
    vendor_id: row.vendor_id ? String(row.vendor_id) : null,
    vendor_freight_requested_at: row.vendor_freight_requested_at ? String(row.vendor_freight_requested_at) : null,
    vendor_wire_cost_cents: asNumber(row.vendor_wire_cost_cents),
    vendor_freight_cost_cents: asNumber(row.vendor_freight_cost_cents),
    vendor_delivered_cost_cents: asNumber(row.vendor_delivered_cost_cents),
    vendor_quote_notes: row.vendor_quote_notes == null ? null : String(row.vendor_quote_notes),
    vendor_quoted_at: row.vendor_quoted_at ? String(row.vendor_quoted_at) : null,
    vendor_freight_email_subject: row.vendor_freight_email_subject == null ? null : String(row.vendor_freight_email_subject),
    vendor_freight_email_body: row.vendor_freight_email_body == null ? null : String(row.vendor_freight_email_body),
    target_margin_pct: asNumber(row.target_margin_pct) ?? DEFAULT_TARGET_MARGIN_PCT,
    freight_markup_mode: normalizeFreightMarkupMode(row.freight_markup_mode),
    customer_delivered_total_cents: asNumber(row.customer_delivered_total_cents),
    customer_total_override: Boolean(row.customer_total_override),
    customer_quote_sent_at: row.customer_quote_sent_at ? String(row.customer_quote_sent_at) : null,
    sales_order_number: row.sales_order_number == null ? null : String(row.sales_order_number),
    sales_order_token: row.sales_order_token == null ? null : String(row.sales_order_token),
    sales_order_signed_by_name: row.sales_order_signed_by_name == null ? null : String(row.sales_order_signed_by_name),
    sales_order_signed_by_title: row.sales_order_signed_by_title == null ? null : String(row.sales_order_signed_by_title),
    sales_order_signed_at: row.sales_order_signed_at ? String(row.sales_order_signed_at) : null,
    sales_order_signature_ip: row.sales_order_signature_ip == null ? null : String(row.sales_order_signature_ip),
    payment_terms: String(row.payment_terms || DEFAULT_PAYMENT_TERMS),
    stripe_invoice_id: row.stripe_invoice_id == null ? null : String(row.stripe_invoice_id),
    stripe_invoice_url: row.stripe_invoice_url == null ? null : String(row.stripe_invoice_url),
    stripe_payment_status: row.stripe_payment_status == null ? null : String(row.stripe_payment_status),
    stripe_payment_intent_id: row.stripe_payment_intent_id == null ? null : String(row.stripe_payment_intent_id),
    stripe_customer_id: row.stripe_customer_id == null ? null : String(row.stripe_customer_id),
    stripe_payment_method_type: row.stripe_payment_method_type == null ? null : String(row.stripe_payment_method_type),
    paid_at: row.paid_at ? String(row.paid_at) : null,
    vendor_purchase_order_id: row.vendor_purchase_order_id ? String(row.vendor_purchase_order_id) : null,
    carrier_name: row.carrier_name == null ? null : String(row.carrier_name),
    pro_bol_number: row.pro_bol_number == null ? null : String(row.pro_bol_number),
    pickup_date: asDate(row.pickup_date),
    estimated_delivery_date: asDate(row.estimated_delivery_date),
    delivered_at: row.delivered_at ? String(row.delivered_at) : null,
    shipped_notified_at: row.shipped_notified_at ? String(row.shipped_notified_at) : null,
    delivered_notified_at: row.delivered_notified_at ? String(row.delivered_notified_at) : null,
    logistics_notes: row.logistics_notes == null ? null : String(row.logistics_notes),
    tracking_url: row.tracking_url == null ? null : String(row.tracking_url),
    vendor_tracking_token: row.vendor_tracking_token == null ? null : String(row.vendor_tracking_token),
    vendor_tracking_token_expires_at: row.vendor_tracking_token_expires_at
      ? String(row.vendor_tracking_token_expires_at)
      : null,
    archived_at: row.archived_at ? String(row.archived_at) : null,
    attio_deal_id: row.attio_deal_id == null ? null : String(row.attio_deal_id),
    items,
  };
}

export function toCustomerSalesOrderView(order: WireOpsOrder): CustomerSalesOrderView {
  return {
    sales_order_number: order.sales_order_number,
    ops_status: order.ops_status,
    customer_name: order.customer_name,
    company: order.company,
    email: order.email,
    phone: order.phone,
    delivery_address: order.delivery_address,
    delivery_city: order.delivery_city,
    delivery_state: order.delivery_state,
    delivery_zip: order.delivery_zip,
    receiving_label: receivingAccessLabel(order.receiving_access),
    customer_notes: order.customer_notes,
    tax_exempt_note: taxExemptNoteFromCustomerNotes(order.customer_notes),
    payment_terms: order.payment_terms || DEFAULT_PAYMENT_TERMS,
    customer_delivered_total_cents: order.customer_delivered_total_cents,
    signed: Boolean(order.sales_order_signed_at),
    sales_order_signed_by_name: order.sales_order_signed_by_name,
    sales_order_signed_by_title: order.sales_order_signed_by_title,
    sales_order_signed_at: order.sales_order_signed_at,
    sales_order_signature_ip: order.sales_order_signed_at ? order.sales_order_signature_ip : null,
    stripe_invoice_url: order.sales_order_signed_at ? order.stripe_invoice_url : null,
    stripe_payment_status: order.stripe_payment_status,
    stripe_payment_method_type: order.stripe_payment_method_type,
    paid: Boolean(order.paid_at) || order.ops_status === "paid" || order.stripe_payment_status === "paid",
    payment_processing: salesOrderPaymentProcessing(order),
    payment_required: salesOrderPaymentRequired(order),
    carrier_name: order.carrier_name,
    pro_bol_number: order.pro_bol_number,
    estimated_delivery_date: order.estimated_delivery_date,
    items: order.items.map((item) => ({
      product_id: publicBanditSku(item.product_id) || item.product_id,
      product_name: item.product_name,
      gauge: item.gauge,
      length_ft: item.length_ft,
      package_label: item.package_label,
      quantity: item.quantity,
    })),
  };
}

async function loadItems(client: SupabaseClient, orderId: string): Promise<WireOrderItemRecord[]> {
  const { data, error } = await client.from("wire_order_items").select("*").eq("order_id", orderId);
  if (error) throw error;
  return (data ?? []).map((row) => mapItem(row as Record<string, unknown>, orderId));
}

export async function getOpsOrder(id: string): Promise<WireOpsOrder | null> {
  const client = db();
  if (!client) {
    return memoryDb().orders.find((order) => order.id === id || order.sales_order_number === id) ?? null;
  }
  const byId = await client.from("wire_orders").select("*").eq("id", id).maybeSingle();
  if (byId.error) throw byId.error;
  if (byId.data) {
    const items = await loadItems(client, String(byId.data.id));
    return mapOrder(byId.data as Record<string, unknown>, items);
  }
  const byNumber = await client.from("wire_orders").select("*").eq("sales_order_number", id).maybeSingle();
  if (byNumber.error) throw byNumber.error;
  if (!byNumber.data) return null;
  const items = await loadItems(client, String(byNumber.data.id));
  return mapOrder(byNumber.data as Record<string, unknown>, items);
}

export async function getOpsOrderByToken(token: string): Promise<WireOpsOrder | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const client = db();
  if (!client) return memoryDb().orders.find((order) => order.sales_order_token === trimmed) ?? null;
  const { data, error } = await client.from("wire_orders").select("*").eq("sales_order_token", trimmed).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const items = await loadItems(client, String(data.id));
  return mapOrder(data as Record<string, unknown>, items);
}

export async function getOpsOrderByInvoiceId(invoiceId: string): Promise<WireOpsOrder | null> {
  const client = db();
  if (!client) return memoryDb().orders.find((order) => order.stripe_invoice_id === invoiceId) ?? null;
  const { data, error } = await client.from("wire_orders").select("*").eq("stripe_invoice_id", invoiceId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const items = await loadItems(client, String(data.id));
  return mapOrder(data as Record<string, unknown>, items);
}

export async function getOpsOrderByPaymentIntentId(paymentIntentId: string): Promise<WireOpsOrder | null> {
  const trimmed = paymentIntentId.trim();
  if (!trimmed) return null;
  const client = db();
  if (!client) return memoryDb().orders.find((order) => order.stripe_payment_intent_id === trimmed) ?? null;
  const { data, error } = await client.from("wire_orders").select("*").eq("stripe_payment_intent_id", trimmed).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const items = await loadItems(client, String(data.id));
  return mapOrder(data as Record<string, unknown>, items);
}

export async function listOpsOrders(
  status?: string | null,
  options?: { archived?: "exclude" | "only" | "include" }
): Promise<WireOpsOrder[]> {
  const archived = options?.archived ?? "exclude";
  const matchesArchive = (order: WireOpsOrder) => {
    if (archived === "include") return true;
    if (archived === "only") return Boolean(order.archived_at);
    return !order.archived_at;
  };
  const client = db();
  if (!client) {
    return memoryDb()
      .orders.filter((order) => (status && isOpsStatus(status) ? order.ops_status === status : true))
      .filter(matchesArchive)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  let query = client.from("wire_orders").select("*").order("created_at", { ascending: false });
  if (status && isOpsStatus(status)) query = query.eq("ops_status", status);
  if (archived === "exclude") query = query.is("archived_at", null);
  if (archived === "only") query = query.not("archived_at", "is", null);
  const { data, error } = await query;
  if (error) throw error;
  const orders: WireOpsOrder[] = [];
  for (const row of data ?? []) {
    const items = await loadItems(client, String(row.id));
    orders.push(mapOrder(row as Record<string, unknown>, items));
  }
  return orders;
}

export async function getOpsOrderByVendorTrackingToken(token: string): Promise<WireOpsOrder | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const client = db();
  if (!client) return memoryDb().orders.find((order) => order.vendor_tracking_token === trimmed) ?? null;
  const { data, error } = await client.from("wire_orders").select("*").eq("vendor_tracking_token", trimmed).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const items = await loadItems(client, String(data.id));
  return mapOrder(data as Record<string, unknown>, items);
}

export async function writeOpsOrderState(id: string, patch: OpsOrderPatch): Promise<WireOpsOrder> {
  const existing = await getOpsOrder(id);
  if (!existing) throw new Error("Order not found.");
  const next: WireOpsOrder = {
    ...existing,
    ...patch,
    ops_status: patch.ops_status ?? existing.ops_status,
    updated_at: new Date().toISOString(),
    items: existing.items,
  };
  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.orders.findIndex((order) => order.id === existing.id);
    if (index >= 0) store.orders[index] = next;
    return next;
  }
  const { items: _items, id: _id, created_at: _created, attio_deal_id: _deal, ...rest } = next;
  const { error } = await client.from("wire_orders").update(rest).eq("id", existing.id);
  if (error) throw error;
  return (await getOpsOrder(existing.id)) ?? next;
}

export async function appendOpsOrderActivity(
  orderId: string,
  input: { actor?: string; action: string; detail?: string | null; metadata?: Record<string, unknown> }
): Promise<WireOrderActivity> {
  const entry: WireOrderActivity = {
    id: randomUUID(),
    order_id: orderId,
    created_at: new Date().toISOString(),
    actor: input.actor?.trim() || "system",
    action: input.action,
    detail: input.detail ?? null,
    metadata: input.metadata ?? {},
  };
  const client = db();
  if (!client) {
    memoryDb().activity.unshift(entry);
    return entry;
  }
  const { error } = await client.from("wire_order_activity").insert({
    id: entry.id,
    order_id: entry.order_id,
    created_at: entry.created_at,
    actor: entry.actor,
    action: entry.action,
    detail: entry.detail,
    metadata: entry.metadata,
  });
  if (error) {
    console.error("wire order activity insert failed", error);
  }
  return entry;
}

export async function listOpsOrderActivity(orderId: string): Promise<WireOrderActivity[]> {
  const client = db();
  if (!client) {
    return memoryDb()
      .activity.filter((row) => row.order_id === orderId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const { data, error } = await client
    .from("wire_order_activity")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("wire order activity list failed", error);
    return [];
  }
  return (data ?? []).map((row) => ({
    id: String(row.id),
    order_id: String(row.order_id),
    created_at: String(row.created_at),
    actor: String(row.actor ?? "system"),
    action: String(row.action ?? ""),
    detail: row.detail == null ? null : String(row.detail),
    metadata: row.metadata && typeof row.metadata === "object" ? (row.metadata as Record<string, unknown>) : {},
  }));
}

async function allocateSalesOrderNumber(year: number): Promise<string> {
  const client = db();
  if (!client) {
    const store = memoryDb();
    const next = (store.sequences[year] ?? 0) + 1;
    store.sequences[year] = next;
    return formatSalesOrderNumber(year, next);
  }
  const rpc = await client.rpc("next_bandit_sales_order_number", { p_year: year });
  if (!rpc.error && typeof rpc.data === "string") return rpc.data;
  const { data, error } = await client.from("wire_orders").select("sales_order_number");
  if (error) throw error;
  let max = 0;
  for (const row of data ?? []) {
    const parsed = row.sales_order_number ? parseSalesOrderNumber(String(row.sales_order_number)) : null;
    if (parsed && parsed.year === year) max = Math.max(max, parsed.sequence);
  }
  return formatSalesOrderNumber(year, max + 1);
}

function blankOpsOrder(seed: QuoteOpsSeed): WireOpsOrder {
  const now = seed.createdAt || new Date().toISOString();
  return {
    id: seed.orderId,
    created_at: now,
    updated_at: now,
    status: "quote_requested",
    ops_status: "quote_requested",
    customer_id: null,
    customer_name: seed.customer_name,
    company: seed.company,
    email: seed.email,
    phone: seed.phone ?? null,
    delivery_address: seed.delivery_address,
    delivery_city: seed.delivery_city,
    delivery_state: seed.delivery_state,
    delivery_zip: seed.delivery_zip,
    receiving_access: seed.receiving_access ?? null,
    residential_delivery: Boolean(seed.residential_delivery),
    limited_access: Boolean(seed.limited_access),
    delivery_appointment: Boolean(seed.delivery_appointment),
    inside_delivery: Boolean(seed.inside_delivery),
    equipment_make: seed.equipment_make ?? null,
    equipment_model: seed.equipment_model ?? null,
    customer_notes: seed.customer_notes ?? null,
    product_subtotal: seed.product_subtotal ?? null,
    freight_status: "quoted_separately",
    vendor_id: null,
    vendor_freight_requested_at: null,
    vendor_wire_cost_cents: null,
    vendor_freight_cost_cents: null,
    vendor_delivered_cost_cents: null,
    vendor_quote_notes: null,
    vendor_quoted_at: null,
    vendor_freight_email_subject: null,
    vendor_freight_email_body: null,
    target_margin_pct: DEFAULT_TARGET_MARGIN_PCT,
    freight_markup_mode: DEFAULT_FREIGHT_MARKUP_MODE,
    customer_delivered_total_cents: null,
    customer_total_override: false,
    customer_quote_sent_at: null,
    sales_order_number: null,
    sales_order_token: null,
    sales_order_signed_by_name: null,
    sales_order_signed_by_title: null,
    sales_order_signed_at: null,
    sales_order_signature_ip: null,
    payment_terms: DEFAULT_PAYMENT_TERMS,
    stripe_invoice_id: null,
    stripe_invoice_url: null,
    stripe_payment_status: null,
    stripe_payment_intent_id: null,
    stripe_customer_id: null,
    stripe_payment_method_type: null,
    paid_at: null,
    vendor_purchase_order_id: null,
    carrier_name: null,
    pro_bol_number: null,
    pickup_date: null,
    estimated_delivery_date: null,
    delivered_at: null,
    shipped_notified_at: null,
    delivered_notified_at: null,
    logistics_notes: null,
    tracking_url: null,
    vendor_tracking_token: null,
    vendor_tracking_token_expires_at: null,
    archived_at: null,
    attio_deal_id: null,
    items: seed.items.map((item) => ({
      id: randomUUID(),
      order_id: seed.orderId,
      product_id: item.product_id,
      product_name: item.product_name,
      gauge: item.gauge == null ? null : String(item.gauge),
      length_ft: item.length_ft ?? null,
      package_label: item.package_label ?? null,
      unit_price: item.unit_price ?? 0,
      quantity: item.quantity,
      line_total: item.line_total ?? 0,
    })),
  };
}

export async function upsertOpsFromQuote(seed: QuoteOpsSeed): Promise<WireOpsOrder> {
  const existing = await getOpsOrder(seed.orderId);
  const next = existing
    ? {
        ...existing,
        customer_name: seed.customer_name,
        company: seed.company,
        email: seed.email,
        phone: seed.phone ?? existing.phone,
        delivery_address: seed.delivery_address,
        delivery_city: seed.delivery_city,
        delivery_state: seed.delivery_state,
        delivery_zip: seed.delivery_zip,
        receiving_access: seed.receiving_access ?? existing.receiving_access,
        residential_delivery: seed.residential_delivery ?? existing.residential_delivery,
        limited_access: seed.limited_access ?? existing.limited_access,
        delivery_appointment: seed.delivery_appointment ?? existing.delivery_appointment,
        inside_delivery: seed.inside_delivery ?? existing.inside_delivery,
        customer_notes: seed.customer_notes ?? existing.customer_notes,
        items: seed.items.length ? blankOpsOrder(seed).items : existing.items,
        updated_at: new Date().toISOString(),
      }
    : blankOpsOrder(seed);

  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.orders.findIndex((order) => order.id === next.id);
    if (index >= 0) store.orders[index] = next;
    else store.orders.unshift(next);
    return next;
  }

  const patch = {
    ops_status: next.ops_status,
    receiving_access: next.receiving_access,
    residential_delivery: next.residential_delivery,
    limited_access: next.limited_access,
    delivery_appointment: next.delivery_appointment,
    inside_delivery: next.inside_delivery,
    payment_terms: next.payment_terms,
    target_margin_pct: next.target_margin_pct,
    updated_at: next.updated_at,
  };
  const { error } = await client.from("wire_orders").update(patch).eq("id", seed.orderId);
  if (error && /residential_delivery|limited_access|delivery_appointment|inside_delivery/i.test(error.message || "")) {
    const { error: legacyError } = await client
      .from("wire_orders")
      .update({
        ops_status: next.ops_status,
        receiving_access: next.receiving_access,
        payment_terms: next.payment_terms,
        target_margin_pct: next.target_margin_pct,
        updated_at: next.updated_at,
      })
      .eq("id", seed.orderId);
    if (legacyError) console.error("wire order ops upsert failed", legacyError);
  } else if (error) {
    console.error("wire order ops upsert failed", error);
  }
  return (await getOpsOrder(seed.orderId)) ?? next;
}

export type OpsOrderPatch = Partial<
  Omit<WireOpsOrder, "id" | "created_at" | "items" | "ops_status">
> & { ops_status?: OpsStatus };

export async function updateOpsOrder(id: string, patch: OpsOrderPatch): Promise<WireOpsOrder> {
  const existing = await getOpsOrder(id);
  if (!existing) throw new Error("Order not found.");
  const nextStatus = patch.ops_status ? advanceOpsStatus(existing.ops_status, patch.ops_status) : existing.ops_status;
  const next: WireOpsOrder = {
    ...existing,
    ...patch,
    ops_status: nextStatus,
    updated_at: new Date().toISOString(),
    items: existing.items,
  };

  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.orders.findIndex((order) => order.id === existing.id);
    if (index >= 0) store.orders[index] = next;
    return next;
  }

  const { items: _items, id: _id, created_at: _created, attio_deal_id: _deal, ...rest } = next;
  const { error } = await client.from("wire_orders").update(rest).eq("id", existing.id);
  if (error) throw error;
  return (await getOpsOrder(existing.id)) ?? next;
}

export async function persistAttioDealId(orderId: string, dealId: string): Promise<void> {
  const trimmed = dealId.trim();
  if (!orderId || !trimmed) return;
  const existing = await getOpsOrder(orderId);
  if (!existing) return;
  if (existing.attio_deal_id === trimmed) return;

  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.orders.findIndex((order) => order.id === existing.id);
    if (index >= 0) {
      store.orders[index] = { ...store.orders[index], attio_deal_id: trimmed, updated_at: new Date().toISOString() };
    }
    return;
  }

  const { error } = await client.from("wire_orders").update({ attio_deal_id: trimmed }).eq("id", existing.id);
  if (error) {
    console.error("wire order attio_deal_id persist failed", error);
  }
}

export async function ensureSalesOrderIdentity(order: WireOpsOrder): Promise<WireOpsOrder> {
  if (order.sales_order_number && order.sales_order_token) return order;
  const year = new Date().getUTCFullYear();
  return updateOpsOrder(order.id, {
    sales_order_number: order.sales_order_number || (await allocateSalesOrderNumber(year)),
    sales_order_token: order.sales_order_token || generateSalesOrderToken(),
    payment_terms: order.payment_terms || DEFAULT_PAYMENT_TERMS,
  });
}

export async function recordVendorQuote(
  id: string,
  input: {
    vendor_id?: string | null;
    vendor_wire_cost_cents?: number | null;
    vendor_freight_cost_cents?: number | null;
    vendor_delivered_cost_cents?: number | null;
    vendor_quote_notes?: string | null;
    target_margin_pct?: number | null;
    freight_markup_mode?: FreightMarkupMode | string | null;
    customer_delivered_total_cents?: number | null;
    customer_total_override?: boolean | null;
  }
): Promise<WireOpsOrder> {
  const existing = await getOpsOrder(id);
  const delivered = vendorDeliveredCostCents(input);
  if (delivered == null) throw new Error("Enter the vendor delivered cost.");
  const margin = input.target_margin_pct ?? existing?.target_margin_pct ?? DEFAULT_TARGET_MARGIN_PCT;
  const freightMarkupMode = normalizeFreightMarkupMode(input.freight_markup_mode ?? existing?.freight_markup_mode);
  const overrideProvided = input.customer_delivered_total_cents != null;
  const overrideActive =
    input.customer_total_override === true || (input.customer_total_override !== false && overrideProvided);
  const calculated = customerTotalFromQuoteMath({
    wireCostCents: input.vendor_wire_cost_cents,
    freightCostCents: input.vendor_freight_cost_cents,
    deliveredCostCents: delivered,
    marginPct: margin,
    freightMarkupMode,
  });
  if (calculated == null) throw new Error("Enter the vendor delivered cost.");
  const customerTotal = overrideActive
    ? Math.max(0, Math.round(input.customer_delivered_total_cents ?? calculated))
    : calculated;
  return updateOpsOrder(id, {
    vendor_id: input.vendor_id ?? undefined,
    vendor_wire_cost_cents: input.vendor_wire_cost_cents ?? null,
    vendor_freight_cost_cents: input.vendor_freight_cost_cents ?? null,
    vendor_delivered_cost_cents: delivered,
    vendor_quote_notes: input.vendor_quote_notes ?? null,
    vendor_quoted_at: new Date().toISOString(),
    target_margin_pct: margin,
    freight_markup_mode: freightMarkupMode,
    customer_delivered_total_cents: customerTotal,
    customer_total_override: overrideActive,
    ops_status: "vendor_quoted",
  });
}

export async function signSalesOrder(
  token: string,
  input: { name: string; title?: string | null; agreed: boolean; ip?: string | null; notify?: boolean }
): Promise<WireOpsOrder> {
  const order = await getOpsOrderByToken(token);
  if (!order) throw new Error("Sales Order not found.");
  if (!input.agreed) {
    throw new Error("Please confirm that you agree to the Commercial Terms & Conditions and authorize this Sales Order.");
  }
  const name = input.name.trim();
  const title = (input.title || "").trim();
  if (!name) throw new Error("Signer full name is required.");
  if (order.sales_order_signed_at) return order;
  if (!order.customer_delivered_total_cents) throw new Error("This Sales Order is not ready to sign.");
  const signed = await updateOpsOrder(order.id, {
    sales_order_signed_by_name: name,
    sales_order_signed_by_title: title || null,
    sales_order_signed_at: new Date().toISOString(),
    sales_order_signature_ip: input.ip ?? null,
    ops_status: "sales_order_signed",
  });
  if (input.notify !== false) {
    try {
      const { sendSalesOrderSignedEmails } = await import("@/lib/order-to-cash-emails");
      await sendSalesOrderSignedEmails(signed);
    } catch (error) {
      console.error("sales order signed emails failed", error);
    }
  }
  try {
    const { syncOpsOrderDealBestEffort } = await import("@/lib/attio-order-sync");
    await syncOpsOrderDealBestEffort(signed, "sales_order_signed");
  } catch (error) {
    console.error("Attio sales order signed sync failed", error);
  }
  return signed;
}

export function summarizeOpsOrders(orders: WireOpsOrder[]) {
  const active = orders.filter((order) => !order.archived_at);
  return {
    quoteRequested: active.filter((order) => order.ops_status === "quote_requested").length,
    awaitingVendor: active.filter((order) => order.ops_status === "vendor_freight_requested").length,
    awaitingCustomer: active.filter((order) => order.ops_status === "vendor_quoted" || order.ops_status === "customer_quoted").length,
    signedUnpaid: active.filter((order) => order.ops_status === "sales_order_signed" || order.ops_status === "po_issued").length,
    inTransit: active.filter((order) => order.ops_status === "in_transit" || order.ops_status === "paid").length,
  };
}

export function salesOrderIsPaid(order: {
  paid_at?: string | null;
  ops_status?: string | null;
  stripe_payment_status?: string | null;
}): boolean {
  return Boolean(order.paid_at) || order.ops_status === "paid" || order.stripe_payment_status === "paid";
}

export async function reviseSalesOrder(id: string, reason?: string | null): Promise<WireOpsOrder> {
  const order = await getOpsOrder(id);
  if (!order) throw new Error("Order not found.");
  if (salesOrderIsPaid(order) || ["in_transit", "delivered", "vendor_paid"].includes(order.ops_status)) {
    throw new Error("This Sales Order is already paid or in fulfillment. Voiding it requires a refund workflow first.");
  }
  const nextStatus: OpsStatus = order.vendor_delivered_cost_cents != null ? "vendor_quoted" : "quote_requested";
  const revised = await writeOpsOrderState(order.id, {
    sales_order_signed_by_name: null,
    sales_order_signed_by_title: null,
    sales_order_signed_at: null,
    sales_order_signature_ip: null,
    customer_quote_sent_at: null,
    stripe_invoice_id: null,
    stripe_invoice_url: null,
    stripe_payment_intent_id: null,
    stripe_payment_status: null,
    stripe_payment_method_type: null,
    ops_status: nextStatus,
  });
  await appendOpsOrderActivity(order.id, {
    actor: "admin",
    action: "sales_order_revised",
    detail: reason?.trim() || "Sales Order voided and reset for re-issue.",
    metadata: {
      previous_status: order.ops_status,
      previous_signed_at: order.sales_order_signed_at,
      sales_order_number: order.sales_order_number,
    },
  });
  return revised;
}

export type OpsOrderNavRow = {
  ops_status: string | null;
  archived_at: string | null;
  status: string | null;
};

/** Lightweight order rows for admin nav badges — skips line-item loading. */
export async function listOpsOrderNavRows(): Promise<OpsOrderNavRow[]> {
  const client = db();
  if (!client) {
    return memoryDb().orders.map((order) => ({
      ops_status: order.ops_status,
      archived_at: order.archived_at,
      status: order.status,
    }));
  }
  const { data, error } = await client.from("wire_orders").select("ops_status, archived_at, status");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    ops_status: row.ops_status == null ? null : String(row.ops_status),
    archived_at: row.archived_at ? String(row.archived_at) : null,
    status: row.status == null ? null : String(row.status),
  }));
}

export async function setOpsOrderArchived(id: string, archived: boolean): Promise<WireOpsOrder> {
  const order = await getOpsOrder(id);
  if (!order) throw new Error("Order not found.");
  const updated = await writeOpsOrderState(order.id, {
    archived_at: archived ? new Date().toISOString() : null,
  });
  await appendOpsOrderActivity(order.id, {
    actor: "admin",
    action: archived ? "order_archived" : "order_unarchived",
    detail: archived ? "Order archived from the active Order-to-Cash list." : "Order restored to the active list.",
  });
  return updated;
}
