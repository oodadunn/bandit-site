/**
 * Multi-vendor freight RFQ store for Order-to-Cash.
 * Service-role only. Vendor identity and costs stay on admin surfaces.
 */
import { randomBytes, randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  DEFAULT_TARGET_MARGIN_PCT,
  getOpsOrder,
  isOrderOpsDbConfigured,
  recordVendorQuote,
  vendorDeliveredCostCents,
  type FreightMarkupMode,
  type WireOpsOrder,
} from "@/lib/order-to-cash";
import { quoteMathBreakdown } from "@/lib/quote-math";
import { getSiteBaseUrl } from "@/lib/stripe";
import {
  computeVendorUnitCostCents,
  listVendors,
  vendorCostSnapshotFromSubmission,
  type VendorRecord,
} from "@/lib/purchase-orders";
import { latestApprovedVendorCostsForVendor } from "@/lib/vendor-pricing-store";

export const RFQ_STATUSES = ["draft", "requested", "quoted", "selected", "declined"] as const;
export type VendorRfqStatus = (typeof RFQ_STATUSES)[number];

export type VendorRfqRecord = {
  id: string;
  order_id: string;
  vendor_id: string;
  status: VendorRfqStatus;
  email_subject: string | null;
  email_body: string | null;
  requested_at: string | null;
  wire_cost_cents: number | null;
  freight_cost_cents: number | null;
  delivered_cost_cents: number | null;
  lead_time: string | null;
  notes: string | null;
  origin_warehouse: string | null;
  quoted_at: string | null;
  selected_at: string | null;
  response_token: string | null;
  response_token_expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type VendorRfqView = VendorRfqRecord & {
  vendor_name: string;
  vendor_email: string | null;
  vendor_contact_name: string | null;
  landed_cost_cents: number | null;
  suggested_customer_total_cents: number | null;
  gross_margin_cents: number | null;
  gross_margin_pct: number | null;
  quote_url: string | null;
};

export const VENDOR_RFQ_TOKEN_TTL_MS = 45 * 24 * 60 * 60 * 1000;

export function generateVendorRfqResponseToken(): string {
  return randomBytes(32).toString("hex");
}

export function vendorRfqQuoteUrl(token: string): string {
  return `${getSiteBaseUrl()}/vendor-rfq/${encodeURIComponent(token)}`;
}

export function vendorRfqTokenExpiresAt(from = new Date()): string {
  return new Date(from.getTime() + VENDOR_RFQ_TOKEN_TTL_MS).toISOString();
}

export function isVendorRfqResponseToken(value: string | null | undefined): boolean {
  return Boolean(value && /^[a-f0-9]{32,128}$/i.test(value.trim()));
}

type MemoryDb = {
  rfqs: VendorRfqRecord[];
  forceMemory: boolean;
};

const globalStore = globalThis as typeof globalThis & { __banditVendorRfqs?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditVendorRfqs) {
    globalStore.__banditVendorRfqs = { rfqs: [], forceMemory: false };
  }
  return globalStore.__banditVendorRfqs;
}

export function resetVendorRfqStoreForTests(): void {
  globalStore.__banditVendorRfqs = { rfqs: [], forceMemory: true };
}

function db(): SupabaseClient | null {
  if (memoryDb().forceMemory) return null;
  if (!isOrderOpsDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function isRfqStatus(value: unknown): value is VendorRfqStatus {
  return typeof value === "string" && (RFQ_STATUSES as readonly string[]).includes(value);
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function mapRfq(row: Record<string, unknown>): VendorRfqRecord {
  return {
    id: String(row.id ?? randomUUID()),
    order_id: String(row.order_id),
    vendor_id: String(row.vendor_id),
    status: isRfqStatus(row.status) ? row.status : "draft",
    email_subject: row.email_subject == null ? null : String(row.email_subject),
    email_body: row.email_body == null ? null : String(row.email_body),
    requested_at: row.requested_at ? String(row.requested_at) : null,
    wire_cost_cents: asNumber(row.wire_cost_cents),
    freight_cost_cents: asNumber(row.freight_cost_cents),
    delivered_cost_cents: asNumber(row.delivered_cost_cents),
    lead_time: row.lead_time == null ? null : String(row.lead_time),
    notes: row.notes == null ? null : String(row.notes),
    origin_warehouse: row.origin_warehouse == null ? null : String(row.origin_warehouse),
    quoted_at: row.quoted_at ? String(row.quoted_at) : null,
    selected_at: row.selected_at ? String(row.selected_at) : null,
    response_token: row.response_token == null || row.response_token === "" ? null : String(row.response_token),
    response_token_expires_at: row.response_token_expires_at ? String(row.response_token_expires_at) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function rfqLandedCostCents(rfq: Pick<VendorRfqRecord, "wire_cost_cents" | "freight_cost_cents" | "delivered_cost_cents">): number | null {
  return vendorDeliveredCostCents({
    vendor_wire_cost_cents: rfq.wire_cost_cents,
    vendor_freight_cost_cents: rfq.freight_cost_cents,
    vendor_delivered_cost_cents: rfq.delivered_cost_cents,
  });
}

export function rfqMarginView(
  landedCostCents: number | null,
  marginPct = DEFAULT_TARGET_MARGIN_PCT,
  extras?: {
    wireCostCents?: number | null;
    freightCostCents?: number | null;
    freightMarkupMode?: FreightMarkupMode | string | null;
  }
): {
  suggested_customer_total_cents: number | null;
  gross_margin_cents: number | null;
  gross_margin_pct: number | null;
} {
  if (landedCostCents == null) {
    return { suggested_customer_total_cents: null, gross_margin_cents: null, gross_margin_pct: null };
  }
  const breakdown = quoteMathBreakdown({
    wireCostCents: extras?.wireCostCents,
    freightCostCents: extras?.freightCostCents,
    deliveredCostCents: landedCostCents,
    marginPct,
    freightMarkupMode: extras?.freightMarkupMode,
  });
  if (!breakdown) {
    return { suggested_customer_total_cents: null, gross_margin_cents: null, gross_margin_pct: null };
  }
  return {
    suggested_customer_total_cents: breakdown.calculatedCustomerTotalCents,
    gross_margin_cents: breakdown.calculatedCustomerTotalCents - breakdown.landedCostCents,
    gross_margin_pct: breakdown.calculatedCustomerTotalCents > 0
      ? Math.round(((breakdown.calculatedCustomerTotalCents - breakdown.landedCostCents) / breakdown.calculatedCustomerTotalCents) * 1000) / 10
      : null,
  };
}

export async function estimateVendorWireCostCents(order: WireOpsOrder, vendor: VendorRecord): Promise<number | null> {
  const submission = await latestApprovedVendorCostsForVendor(vendor).catch(() => null);
  if (!submission) return null;
  const costs = vendorCostSnapshotFromSubmission(submission);
  let total = 0;
  let priced = false;
  for (const item of order.items) {
    const cost = computeVendorUnitCostCents(item.product_id, item.quantity, costs);
    if (cost.costTbd) continue;
    total += cost.unitCostCents * item.quantity;
    priced = true;
  }
  return priced ? total : null;
}

async function persist(record: VendorRfqRecord): Promise<VendorRfqRecord> {
  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.rfqs.findIndex((row) => row.order_id === record.order_id && row.vendor_id === record.vendor_id);
    if (index >= 0) store.rfqs[index] = record;
    else store.rfqs.push(record);
    return record;
  }
  const { data, error } = await client
    .from("wire_order_vendor_rfqs")
    .upsert(record, { onConflict: "order_id,vendor_id" })
    .select("*")
    .single();
  if (error) throw error;
  return mapRfq(data as Record<string, unknown>);
}

export async function listVendorRfqs(orderId: string): Promise<VendorRfqRecord[]> {
  const client = db();
  if (!client) {
    return memoryDb()
      .rfqs.filter((row) => row.order_id === orderId)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
  }
  const { data, error } = await client
    .from("wire_order_vendor_rfqs")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []).map((row) => mapRfq(row as Record<string, unknown>));
}

export async function upsertVendorRfq(
  orderId: string,
  vendorId: string,
  patch: Partial<Omit<VendorRfqRecord, "id" | "order_id" | "vendor_id" | "created_at">>
): Promise<VendorRfqRecord> {
  const existing = (await listVendorRfqs(orderId)).find((row) => row.vendor_id === vendorId);
  const now = new Date().toISOString();
  const next: VendorRfqRecord = {
    id: existing?.id ?? randomUUID(),
    order_id: orderId,
    vendor_id: vendorId,
    status: patch.status ?? existing?.status ?? "draft",
    email_subject: patch.email_subject ?? existing?.email_subject ?? null,
    email_body: patch.email_body ?? existing?.email_body ?? null,
    requested_at: patch.requested_at ?? existing?.requested_at ?? null,
    wire_cost_cents: patch.wire_cost_cents !== undefined ? patch.wire_cost_cents : existing?.wire_cost_cents ?? null,
    freight_cost_cents:
      patch.freight_cost_cents !== undefined ? patch.freight_cost_cents : existing?.freight_cost_cents ?? null,
    delivered_cost_cents:
      patch.delivered_cost_cents !== undefined ? patch.delivered_cost_cents : existing?.delivered_cost_cents ?? null,
    lead_time: patch.lead_time !== undefined ? patch.lead_time : existing?.lead_time ?? null,
    notes: patch.notes !== undefined ? patch.notes : existing?.notes ?? null,
    origin_warehouse: patch.origin_warehouse !== undefined ? patch.origin_warehouse : existing?.origin_warehouse ?? null,
    quoted_at: patch.quoted_at ?? existing?.quoted_at ?? null,
    selected_at: patch.selected_at !== undefined ? patch.selected_at : existing?.selected_at ?? null,
    response_token: patch.response_token ?? existing?.response_token ?? generateVendorRfqResponseToken(),
    response_token_expires_at:
      patch.response_token_expires_at !== undefined
        ? patch.response_token_expires_at
        : existing?.response_token_expires_at ?? vendorRfqTokenExpiresAt(),
    created_at: existing?.created_at ?? now,
    updated_at: now,
  };
  return persist(next);
}

function synthesizeLegacyRfq(order: WireOpsOrder, vendor: VendorRecord | undefined): VendorRfqRecord | null {
  if (!order.vendor_id) return null;
  return {
    id: `legacy-${order.id}`,
    order_id: order.id,
    vendor_id: order.vendor_id,
    status: order.vendor_quoted_at ? "quoted" : order.vendor_freight_requested_at ? "requested" : "draft",
    email_subject: order.vendor_freight_email_subject,
    email_body: order.vendor_freight_email_body,
    requested_at: order.vendor_freight_requested_at,
    wire_cost_cents: order.vendor_wire_cost_cents,
    freight_cost_cents: order.vendor_freight_cost_cents,
    delivered_cost_cents: order.vendor_delivered_cost_cents,
    lead_time: null,
    notes: order.vendor_quote_notes,
    origin_warehouse: null,
    quoted_at: order.vendor_quoted_at,
    selected_at: order.vendor_quoted_at,
    response_token: null,
    response_token_expires_at: null,
    created_at: order.created_at,
    updated_at: order.updated_at,
    ...(vendor ? {} : {}),
  };
}

export async function getVendorRfqByResponseToken(token: string): Promise<VendorRfqRecord | null> {
  const trimmed = token.trim();
  if (!isVendorRfqResponseToken(trimmed)) return null;
  const client = db();
  if (!client) {
    return memoryDb().rfqs.find((row) => row.response_token === trimmed) ?? null;
  }
  const { data, error } = await client
    .from("wire_order_vendor_rfqs")
    .select("*")
    .eq("response_token", trimmed)
    .maybeSingle();
  if (error) throw error;
  return data ? mapRfq(data as Record<string, unknown>) : null;
}

export async function ensureVendorRfqResponseToken(orderId: string, vendorId: string): Promise<VendorRfqRecord> {
  const existing = (await listVendorRfqs(orderId)).find((row) => row.vendor_id === vendorId);
  if (existing?.response_token) {
    if (existing.response_token_expires_at) return existing;
    return upsertVendorRfq(orderId, vendorId, { response_token_expires_at: vendorRfqTokenExpiresAt() });
  }
  return upsertVendorRfq(orderId, vendorId, {
    status: existing?.status ?? "draft",
    response_token: generateVendorRfqResponseToken(),
    response_token_expires_at: vendorRfqTokenExpiresAt(),
  });
}

export async function listVendorRfqViews(order: WireOpsOrder): Promise<VendorRfqView[]> {
  const [rfqs, vendors] = await Promise.all([listVendorRfqs(order.id), listVendors()]);
  const vendorById = new Map(vendors.map((vendor) => [vendor.id, vendor]));
  const rows = [...rfqs];
  if (order.vendor_id && !rows.some((row) => row.vendor_id === order.vendor_id)) {
    const legacy = synthesizeLegacyRfq(order, vendorById.get(order.vendor_id));
    if (legacy) rows.unshift(legacy);
  }
  const ensured: VendorRfqRecord[] = [];
  for (const row of rows) {
    if (row.status === "draft" && !row.response_token) {
      ensured.push(row);
      continue;
    }
    if (row.response_token) {
      ensured.push(row);
      continue;
    }
    ensured.push(await ensureVendorRfqResponseToken(order.id, row.vendor_id));
  }
  return ensured.map((row) => {
    const vendor = vendorById.get(row.vendor_id);
    const landed = rfqLandedCostCents(row);
    const margin = rfqMarginView(landed, order.target_margin_pct, {
      wireCostCents: row.wire_cost_cents,
      freightCostCents: row.freight_cost_cents,
      freightMarkupMode: order.freight_markup_mode,
    });
    return {
      ...row,
      vendor_name: vendor?.name || "Vendor",
      vendor_email: vendor?.email ?? null,
      vendor_contact_name: vendor?.contact_name ?? null,
      landed_cost_cents: landed,
      ...margin,
      quote_url: row.response_token ? vendorRfqQuoteUrl(row.response_token) : null,
    };
  });
}

export async function saveVendorRfqQuote(
  orderId: string,
  vendorId: string,
  input: {
    wire_cost_cents?: number | null;
    freight_cost_cents?: number | null;
    lead_time?: string | null;
    notes?: string | null;
    origin_warehouse?: string | null;
  }
): Promise<VendorRfqRecord> {
  const delivered = vendorDeliveredCostCents({
    vendor_wire_cost_cents: input.wire_cost_cents,
    vendor_freight_cost_cents: input.freight_cost_cents,
  });
  return upsertVendorRfq(orderId, vendorId, {
    wire_cost_cents: input.wire_cost_cents ?? null,
    freight_cost_cents: input.freight_cost_cents ?? null,
    delivered_cost_cents: delivered,
    lead_time: input.lead_time ?? null,
    notes: input.notes ?? null,
    origin_warehouse: input.origin_warehouse !== undefined ? input.origin_warehouse : undefined,
    status: delivered != null ? "quoted" : "requested",
    quoted_at: delivered != null ? new Date().toISOString() : null,
  });
}

export async function selectVendorRfqWinner(orderId: string, vendorId: string): Promise<WireOpsOrder> {
  const order = await getOpsOrder(orderId);
  if (!order) throw new Error("Order not found.");
  const rfqs = await listVendorRfqs(orderId);
  let winner = rfqs.find((row) => row.vendor_id === vendorId) ?? null;
  if (!winner && order.vendor_id === vendorId) {
    winner = await upsertVendorRfq(orderId, vendorId, {
      status: "quoted",
      wire_cost_cents: order.vendor_wire_cost_cents,
      freight_cost_cents: order.vendor_freight_cost_cents,
      delivered_cost_cents: order.vendor_delivered_cost_cents,
      notes: order.vendor_quote_notes,
      quoted_at: order.vendor_quoted_at,
    });
  }
  if (!winner) throw new Error("Vendor RFQ not found.");
  const landed = rfqLandedCostCents(winner);
  if (landed == null) throw new Error("Enter wire and freight cost before selecting a winner.");

  const now = new Date().toISOString();
  for (const row of await listVendorRfqs(orderId)) {
    await upsertVendorRfq(orderId, row.vendor_id, {
      status: row.vendor_id === vendorId ? "selected" : "declined",
      selected_at: row.vendor_id === vendorId ? now : null,
    });
  }

  return recordVendorQuote(orderId, {
    vendor_id: vendorId,
    vendor_wire_cost_cents: winner.wire_cost_cents,
    vendor_freight_cost_cents: winner.freight_cost_cents,
    vendor_delivered_cost_cents: landed,
    vendor_quote_notes: winner.notes,
    target_margin_pct: order.target_margin_pct,
  });
}
