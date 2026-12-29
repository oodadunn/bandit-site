/**
 * Server-side vendor purchase-order builder.
 * Vendor identity and vendor unit costs stay on the server.
 * Public pages and unauthenticated APIs must never import cost helpers into a client bundle.
 */
import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type Stripe from "stripe";
import { bundleTier } from "@/lib/pricing";
import { getStripe } from "@/lib/stripe";
import { getBoxWire, getStumpSpool, getWireSku } from "@/lib/wire-catalog";
import { lookupSkuRecord, publicBanditSku } from "@/lib/bandit-sku";
import {
  latestApprovedVendorCosts,
  listVendorProfiles,
  type VendorPriceSubmission,
} from "@/lib/vendor-pricing-store";
import type { SkuCostOverride } from "@/lib/vendor-pricing-parser";

export const PO_STATUSES = ["draft", "sent", "scheduled_mercury", "paid", "void"] as const;
export type PurchaseOrderStatus = (typeof PO_STATUSES)[number];

export const PAYMENT_TERMS = ["Net 15", "Net 30", "Due on Receipt"] as const;
export type PaymentTerms = (typeof PAYMENT_TERMS)[number] | string;

export const DEFAULT_VENDOR_NAME = "American Baling Products";
export const DEFAULT_PAYMENT_TERMS = "Net 15";

export type PurchaseOrderShipTo = {
  name?: string | null;
  company?: string | null;
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
  phone?: string | null;
  delivery_notes?: string | null;
};

export type PurchaseOrderLineItem = {
  sku: string;
  description: string;
  gauge: string | null;
  length: string | null;
  qty: number;
  unit_type: string;
  vendor_unit_cost_cents: number;
  line_total_cents: number;
  cost_tbd: boolean;
};

export type PurchaseOrderRecord = {
  id: string;
  po_number: string;
  order_id: string | null;
  stripe_session_id: string | null;
  stripe_invoice_id: string | null;
  stripe_subscription_id: string | null;
  vendor_id: string | null;
  vendor_name: string;
  vendor_email: string | null;
  status: PurchaseOrderStatus;
  ship_to: PurchaseOrderShipTo;
  line_items: PurchaseOrderLineItem[];
  subtotal_cents: number;
  freight_cents: number;
  total_cents: number;
  payment_terms: string;
  due_date: string | null;
  mercury_payment_ref: string | null;
  drive_file_id: string | null;
  drive_web_view_link: string | null;
  resend_email_id: string | null;
  sent_at: string | null;
  paid_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export const VENDOR_ONBOARDING_STATUSES = ["pending", "approved", "rejected"] as const;
export type VendorOnboardingStatus = (typeof VENDOR_ONBOARDING_STATUSES)[number];

export type VendorRecord = {
  id: string;
  name: string;
  email: string | null;
  contact_name: string | null;
  payment_terms: string;
  active: boolean;
  notes: string | null;
  dba_name: string | null;
  phone: string | null;
  remit_email: string | null;
  remittance_method: string;
  remit_mailing_address: string | null;
  lead_time_days: number | null;
  warehouse_zips: string[];
  product_lines: string[];
  onboarding_status: VendorOnboardingStatus;
  w9_received_at: string | null;
  w9_storage_path: string | null;
  mercury_remittance_verified_at: string | null;
  onboarding_submitted_at: string | null;
  approved_at: string | null;
  onboarding_token: string | null;
  onboarding_reminder_sent_at: string | null;
  auth_user_id: string | null;
};

export function isVendorOnboardingStatus(value: unknown): value is VendorOnboardingStatus {
  return typeof value === "string" && (VENDOR_ONBOARDING_STATUSES as readonly string[]).includes(value);
}

export function approvedVendorDefaults(
  partial: Partial<VendorRecord> & Pick<VendorRecord, "id" | "name">
): VendorRecord {
  return {
    email: null,
    contact_name: null,
    payment_terms: DEFAULT_PAYMENT_TERMS,
    active: true,
    notes: null,
    dba_name: null,
    phone: null,
    remit_email: null,
    remittance_method: "ACH",
    remit_mailing_address: null,
    lead_time_days: null,
    warehouse_zips: [],
    product_lines: [],
    onboarding_status: "approved",
    w9_received_at: null,
    w9_storage_path: null,
    mercury_remittance_verified_at: null,
    onboarding_submitted_at: null,
    approved_at: null,
    onboarding_token: null,
    onboarding_reminder_sent_at: null,
    auth_user_id: null,
    ...partial,
  };
}

export function mapVendor(row: Record<string, unknown> | VendorRecord): VendorRecord {
  const rawStatus = row.onboarding_status;
  const migrated = isVendorOnboardingStatus(rawStatus);
  const status: VendorOnboardingStatus = migrated ? rawStatus : "approved";
  const legacyReady = !migrated;
  return approvedVendorDefaults({
    id: String(row.id),
    name: String(row.name ?? ""),
    email: (row.email as string) ?? null,
    contact_name: (row.contact_name as string) ?? null,
    payment_terms: String(row.payment_terms ?? DEFAULT_PAYMENT_TERMS),
    active: row.active !== false,
    notes: (row.notes as string) ?? null,
    dba_name: (row.dba_name as string) ?? null,
    phone: (row.phone as string) ?? null,
    remit_email: (row.remit_email as string) ?? null,
    remittance_method: String(row.remittance_method ?? "ACH"),
    remit_mailing_address: (row.remit_mailing_address as string) ?? null,
    lead_time_days: row.lead_time_days == null ? null : Number(row.lead_time_days),
    warehouse_zips: Array.isArray(row.warehouse_zips) ? row.warehouse_zips.map(String) : [],
    product_lines: Array.isArray(row.product_lines) ? row.product_lines.map(String) : [],
    onboarding_status: status,
    w9_received_at: (row.w9_received_at as string) ?? (legacyReady ? new Date(0).toISOString() : null),
    w9_storage_path: (row.w9_storage_path as string) ?? null,
    mercury_remittance_verified_at:
      (row.mercury_remittance_verified_at as string) ?? (legacyReady ? new Date(0).toISOString() : null),
    onboarding_submitted_at: (row.onboarding_submitted_at as string) ?? null,
    approved_at: (row.approved_at as string) ?? null,
    onboarding_token: (row.onboarding_token as string) ?? null,
    onboarding_reminder_sent_at: (row.onboarding_reminder_sent_at as string) ?? null,
    auth_user_id: (row.auth_user_id as string) ?? null,
  });
}

export type VendorCostSnapshot = {
  fullPalletPerLb: number | null;
  underPalletPerLb: number | null;
  stumpPerSpool: number | null;
  skuOverrides: Record<string, SkuCostOverride>;
};

export type PurchaseOrderDraftInput = {
  vendor_id?: string | null;
  vendor_name?: string | null;
  vendor_email?: string | null;
  ship_to?: PurchaseOrderShipTo | null;
  items: Array<{ sku: string; quantity: number; description?: string | null }>;
  freight_cents?: number | null;
  payment_terms?: string | null;
  notes?: string | null;
  order_id?: string | null;
  stripe_session_id?: string | null;
  stripe_invoice_id?: string | null;
  stripe_subscription_id?: string | null;
  issue_date?: Date;
};

export type PurchaseOrderPatch = {
  status?: PurchaseOrderStatus;
  payment_terms?: string;
  due_date?: string | null;
  mercury_payment_ref?: string | null;
  drive_file_id?: string | null;
  drive_web_view_link?: string | null;
  notes?: string | null;
  freight_cents?: number;
  vendor_email?: string | null;
  resend_email_id?: string | null;
  sent_at?: string | null;
  paid_at?: string | null;
};

type MemoryDb = {
  vendors: VendorRecord[];
  orders: PurchaseOrderRecord[];
  sequences: Record<number, number>;
  forceMemory: boolean;
};

const globalStore = globalThis as typeof globalThis & { __banditPurchaseOrders?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditPurchaseOrders) {
    globalStore.__banditPurchaseOrders = {
      vendors: [
        approvedVendorDefaults({
          id: "vendor-american-baling-products",
          name: DEFAULT_VENDOR_NAME,
          notes: "Default active wire vendor for automated purchase orders.",
          w9_received_at: new Date().toISOString(),
          mercury_remittance_verified_at: new Date().toISOString(),
          approved_at: new Date().toISOString(),
        }),
      ],
      orders: [],
      sequences: {},
      forceMemory: false,
    };
  }
  return globalStore.__banditPurchaseOrders;
}

export function enableMemoryPurchaseOrderStore(): void {
  memoryDb().forceMemory = true;
}

export function resetPurchaseOrderStoreForTests(): void {
  globalStore.__banditPurchaseOrders = undefined;
  enableMemoryPurchaseOrderStore();
}

export function isPurchaseOrderDbConfigured(): boolean {
  if (memoryDb().forceMemory) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isPurchaseOrderDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function formatPoNumber(year: number, sequence: number): string {
  return `BW-PO-${year}-${String(sequence).padStart(4, "0")}`;
}

export function parsePoNumber(poNumber: string): { year: number; sequence: number } | null {
  const match = /^BW-PO-(\d{4})-(\d{4})$/.exec(poNumber.trim());
  if (!match) return null;
  return { year: Number(match[1]), sequence: Number(match[2]) };
}

export function nextPoSequence(existingNumbers: string[], year: number): number {
  let max = 0;
  for (const value of existingNumbers) {
    const parsed = parsePoNumber(value);
    if (parsed && parsed.year === year) max = Math.max(max, parsed.sequence);
  }
  return max + 1;
}

export function dueDateForTerms(issueDate: Date, terms: string): string {
  const date = new Date(Date.UTC(issueDate.getUTCFullYear(), issueDate.getUTCMonth(), issueDate.getUTCDate()));
  const normalized = terms.trim().toLowerCase();
  if (normalized === "due on receipt") {
    return date.toISOString().slice(0, 10);
  }
  const days = normalized === "net 30" ? 30 : 15;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function isPurchaseOrderStatus(value: unknown): value is PurchaseOrderStatus {
  return typeof value === "string" && (PO_STATUSES as readonly string[]).includes(value);
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function dollarsToCents(amount: number): number {
  return Math.round(amount * 100);
}

export function vendorCostSnapshotFromSubmission(submission: VendorPriceSubmission | null): VendorCostSnapshot {
  if (!submission) {
    return { fullPalletPerLb: null, underPalletPerLb: null, stumpPerSpool: null, skuOverrides: {} };
  }
  return {
    fullPalletPerLb: submission.parsed_full_pallet_per_lb,
    underPalletPerLb: submission.parsed_under_pallet_per_lb,
    stumpPerSpool: submission.parsed_stump_per_spool,
    skuOverrides: (submission.parsed_sku_overrides || {}) as Record<string, SkuCostOverride>,
  };
}

export function computeVendorUnitCostCents(
  sku: string,
  quantity: number,
  costs: VendorCostSnapshot
): { unitCostCents: number; costTbd: boolean; unitType: string; description: string; gauge: string | null; length: string | null } {
  const product = getWireSku(sku);
  if (product) {
    const tier = bundleTier(quantity, product.bundlesPerGaylord);
    const override = lookupSkuRecord(costs.skuOverrides, product.sku) || lookupSkuRecord(costs.skuOverrides, sku);
    const overrideUsd = tier === "full_pallet" ? override?.fullPalletPriceUsd : override?.underPalletPriceUsd;
    if (overrideUsd != null && Number.isFinite(overrideUsd)) {
      return {
        unitCostCents: dollarsToCents(overrideUsd),
        costTbd: false,
        unitType: "bundle",
        description: product.name,
        gauge: product.gaugeLabel,
        length: product.lengthLabel,
      };
    }
    const rate = tier === "full_pallet" ? costs.fullPalletPerLb : costs.underPalletPerLb;
    if (rate != null && Number.isFinite(rate) && product.weightLb > 0) {
      return {
        unitCostCents: dollarsToCents(product.weightLb * rate),
        costTbd: false,
        unitType: "bundle",
        description: product.name,
        gauge: product.gaugeLabel,
        length: product.lengthLabel,
      };
    }
    return {
      unitCostCents: 0,
      costTbd: true,
      unitType: "bundle",
      description: product.name,
      gauge: product.gaugeLabel,
      length: product.lengthLabel,
    };
  }

  const box = getBoxWire(sku);
  if (box) {
    return {
      unitCostCents: 0,
      costTbd: true,
      unitType: "box",
      description: box.name,
      gauge: String(box.gauge),
      length: `${box.weightLb} lb carton`,
    };
  }

  const spool = getStumpSpool(sku);
  if (spool) {
    if (costs.stumpPerSpool != null && Number.isFinite(costs.stumpPerSpool)) {
      return {
        unitCostCents: dollarsToCents(costs.stumpPerSpool),
        costTbd: false,
        unitType: "spool",
        description: spool.name,
        gauge: String(spool.gauge),
        length: `${spool.weightLb} lb`,
      };
    }
    return {
      unitCostCents: 0,
      costTbd: true,
      unitType: "spool",
      description: spool.name,
      gauge: String(spool.gauge),
      length: `${spool.weightLb} lb`,
    };
  }

  return {
    unitCostCents: 0,
    costTbd: true,
    unitType: "each",
    description: sku,
    gauge: null,
    length: null,
  };
}

export function buildLineItems(
  items: Array<{ sku: string; quantity: number; description?: string | null }>,
  costs: VendorCostSnapshot
): PurchaseOrderLineItem[] {
  return items
    .map((item) => {
      const sku = publicBanditSku(item.sku.trim()) || item.sku.trim();
      const qty = Math.max(0, Math.floor(Number(item.quantity) || 0));
      if (!sku || qty <= 0) return null;
      const cost = computeVendorUnitCostCents(sku, qty, costs);
      return {
        sku,
        description: item.description?.trim() || cost.description,
        gauge: cost.gauge,
        length: cost.length,
        qty,
        unit_type: cost.unitType,
        vendor_unit_cost_cents: cost.unitCostCents,
        line_total_cents: cost.unitCostCents * qty,
        cost_tbd: cost.costTbd,
      } satisfies PurchaseOrderLineItem;
    })
    .filter((item): item is PurchaseOrderLineItem => Boolean(item));
}

export function totalsFromLines(lineItems: PurchaseOrderLineItem[], freightCents = 0): {
  subtotal_cents: number;
  freight_cents: number;
  total_cents: number;
} {
  const subtotal = lineItems.reduce((sum, item) => sum + item.line_total_cents, 0);
  const freight = Math.max(0, Math.round(freightCents || 0));
  return { subtotal_cents: subtotal, freight_cents: freight, total_cents: subtotal + freight };
}

function mapShipTo(value: unknown): PurchaseOrderShipTo {
  if (!value || typeof value !== "object") return {};
  return value as PurchaseOrderShipTo;
}

function mapLineItems(value: unknown): PurchaseOrderLineItem[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const item = row as Record<string, unknown>;
    return {
      sku: String(item.sku ?? ""),
      description: String(item.description ?? ""),
      gauge: item.gauge == null ? null : String(item.gauge),
      length: item.length == null ? null : String(item.length),
      qty: Number(item.qty ?? 0),
      unit_type: String(item.unit_type ?? "bundle"),
      vendor_unit_cost_cents: Number(item.vendor_unit_cost_cents ?? 0),
      line_total_cents: Number(item.line_total_cents ?? 0),
      cost_tbd: Boolean(item.cost_tbd) || Number(item.vendor_unit_cost_cents ?? 0) === 0,
    };
  });
}

function mapOrder(row: Record<string, unknown>): PurchaseOrderRecord {
  return {
    id: String(row.id),
    po_number: String(row.po_number),
    order_id: (row.order_id as string) ?? null,
    stripe_session_id: (row.stripe_session_id as string) ?? null,
    stripe_invoice_id: (row.stripe_invoice_id as string) ?? null,
    stripe_subscription_id: (row.stripe_subscription_id as string) ?? null,
    vendor_id: row.vendor_id ? String(row.vendor_id) : null,
    vendor_name: String(row.vendor_name ?? DEFAULT_VENDOR_NAME),
    vendor_email: (row.vendor_email as string) ?? null,
    status: isPurchaseOrderStatus(row.status) ? row.status : "draft",
    ship_to: mapShipTo(row.ship_to),
    line_items: mapLineItems(row.line_items),
    subtotal_cents: Number(row.subtotal_cents ?? 0),
    freight_cents: Number(row.freight_cents ?? 0),
    total_cents: Number(row.total_cents ?? 0),
    payment_terms: String(row.payment_terms ?? DEFAULT_PAYMENT_TERMS),
    due_date: row.due_date ? String(row.due_date).slice(0, 10) : null,
    mercury_payment_ref: (row.mercury_payment_ref as string) ?? null,
    drive_file_id: (row.drive_file_id as string) ?? null,
    drive_web_view_link: (row.drive_web_view_link as string) ?? null,
    resend_email_id: (row.resend_email_id as string) ?? null,
    sent_at: (row.sent_at as string) ?? null,
    paid_at: (row.paid_at as string) ?? null,
    notes: (row.notes as string) ?? null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function purchaseOrderDb(): SupabaseClient | null {
  return db();
}

export function memoryPurchaseOrderVendors(): VendorRecord[] {
  return memoryDb().vendors;
}

export async function listAllVendors(): Promise<VendorRecord[]> {
  const client = db();
  if (!client) return memoryDb().vendors.map((vendor) => mapVendor(vendor));
  const { data, error } = await client.from("vendors").select("*").order("name");
  if (error) throw error;
  return (data ?? []).map((row) => mapVendor(row as Record<string, unknown>));
}

export async function getVendor(id: string): Promise<VendorRecord | null> {
  const client = db();
  if (!client) return memoryDb().vendors.find((vendor) => vendor.id === id) ?? null;
  const { data, error } = await client.from("vendors").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? mapVendor(data as Record<string, unknown>) : null;
}

export async function listVendors(): Promise<VendorRecord[]> {
  const client = db();
  if (!client) return memoryDb().vendors.filter((vendor) => vendor.active).map((vendor) => mapVendor(vendor));
  const { data, error } = await client.from("vendors").select("*").eq("active", true).order("name");
  if (error) {
    const profiles = await listVendorProfiles().catch(() => []);
    if (profiles.length) {
      return profiles.map((profile) =>
        approvedVendorDefaults({
          id: profile.id,
          name: profile.vendor_name,
          email: profile.allowed_emails[0] ?? null,
          contact_name: profile.contact_name,
          active: profile.active,
          notes: profile.notes,
        })
      );
    }
    throw error;
  }
  if (data?.length) return data.map((row) => mapVendor(row as Record<string, unknown>));
  return [
    approvedVendorDefaults({
      id: "vendor-american-baling-products",
      name: DEFAULT_VENDOR_NAME,
    }),
  ];
}

export async function resolveDefaultVendor(vendorId?: string | null): Promise<VendorRecord> {
  const vendors = await listVendors();
  if (vendorId) {
    const match = vendors.find((vendor) => vendor.id === vendorId);
    if (match) return match;
    const stored = await getVendor(vendorId);
    if (stored) return stored;
  }
  return (
    vendors[0] ??
    approvedVendorDefaults({
      id: "vendor-american-baling-products",
      name: DEFAULT_VENDOR_NAME,
    })
  );
}

async function allocatePoNumber(year: number): Promise<string> {
  const client = db();
  if (!client) {
    const store = memoryDb();
    const next = (store.sequences[year] ?? nextPoSequence(store.orders.map((order) => order.po_number), year) - 1) + 1;
    store.sequences[year] = next;
    return formatPoNumber(year, next);
  }
  const rpc = await client.rpc("next_bandit_po_number", { p_year: year });
  if (!rpc.error && typeof rpc.data === "string") return rpc.data;
  const { data, error } = await client.from("vendor_purchase_orders").select("po_number");
  if (error) throw error;
  const sequence = nextPoSequence((data ?? []).map((row) => String(row.po_number)), year);
  return formatPoNumber(year, sequence);
}

export async function findPurchaseOrderByStripeIds(input: {
  stripe_session_id?: string | null;
  stripe_invoice_id?: string | null;
}): Promise<PurchaseOrderRecord | null> {
  const client = db();
  if (!client) {
    return (
      memoryDb().orders.find((order) => {
        if (input.stripe_session_id && order.stripe_session_id === input.stripe_session_id) return true;
        if (input.stripe_invoice_id && order.stripe_invoice_id === input.stripe_invoice_id) return true;
        return false;
      }) ?? null
    );
  }
  if (input.stripe_session_id) {
    const { data, error } = await client
      .from("vendor_purchase_orders")
      .select("*")
      .eq("stripe_session_id", input.stripe_session_id)
      .maybeSingle();
    if (error) throw error;
    if (data) return mapOrder(data as Record<string, unknown>);
  }
  if (input.stripe_invoice_id) {
    const { data, error } = await client
      .from("vendor_purchase_orders")
      .select("*")
      .eq("stripe_invoice_id", input.stripe_invoice_id)
      .maybeSingle();
    if (error) throw error;
    if (data) return mapOrder(data as Record<string, unknown>);
  }
  return null;
}

export async function findPurchaseOrderBySubscription(subscriptionId: string): Promise<PurchaseOrderRecord | null> {
  const client = db();
  if (!client) {
    return (
      memoryDb()
        .orders.filter((order) => order.stripe_subscription_id === subscriptionId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null
    );
  }
  const { data, error } = await client
    .from("vendor_purchase_orders")
    .select("*")
    .eq("stripe_subscription_id", subscriptionId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? mapOrder(data as Record<string, unknown>) : null;
}

export async function getPurchaseOrder(id: string): Promise<PurchaseOrderRecord | null> {
  const client = db();
  if (!client) return memoryDb().orders.find((order) => order.id === id || order.po_number === id) ?? null;
  const byId = await client.from("vendor_purchase_orders").select("*").eq("id", id).maybeSingle();
  if (byId.error) throw byId.error;
  if (byId.data) return mapOrder(byId.data as Record<string, unknown>);
  const byNumber = await client.from("vendor_purchase_orders").select("*").eq("po_number", id).maybeSingle();
  if (byNumber.error) throw byNumber.error;
  return byNumber.data ? mapOrder(byNumber.data as Record<string, unknown>) : null;
}

export async function listPurchaseOrders(filters?: {
  status?: string | null;
  vendor?: string | null;
}): Promise<PurchaseOrderRecord[]> {
  const client = db();
  const status = filters?.status?.trim() || null;
  const vendor = filters?.vendor?.trim().toLowerCase() || null;
  if (!client) {
    return memoryDb()
      .orders.filter((order) => (status ? order.status === status : true))
      .filter((order) =>
        vendor ? order.vendor_name.toLowerCase().includes(vendor) || order.vendor_id === filters?.vendor : true
      )
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  let query = client.from("vendor_purchase_orders").select("*").order("created_at", { ascending: false });
  if (status && isPurchaseOrderStatus(status)) query = query.eq("status", status);
  if (filters?.vendor) query = query.or(`vendor_id.eq.${filters.vendor},vendor_name.ilike.%${filters.vendor}%`);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => mapOrder(row as Record<string, unknown>));
}

export function isVendorVisiblePurchaseOrder(order: PurchaseOrderRecord): boolean {
  return order.status !== "draft" && order.status !== "void";
}

export async function listPurchaseOrdersForVendor(vendorId: string): Promise<PurchaseOrderRecord[]> {
  const trimmed = vendorId.trim();
  if (!trimmed) return [];
  const client = db();
  if (!client) {
    return memoryDb()
      .orders.filter((order) => order.vendor_id === trimmed && isVendorVisiblePurchaseOrder(order))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }
  const { data, error } = await client
    .from("vendor_purchase_orders")
    .select("*")
    .eq("vendor_id", trimmed)
    .neq("status", "draft")
    .neq("status", "void")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => mapOrder(row as Record<string, unknown>)).filter(isVendorVisiblePurchaseOrder);
}

async function insertPurchaseOrder(record: PurchaseOrderRecord): Promise<PurchaseOrderRecord> {
  const client = db();
  if (!client) {
    memoryDb().orders.unshift(record);
    return record;
  }
  const { data, error } = await client.from("vendor_purchase_orders").insert(record).select("*").single();
  if (error) {
    if (error.code === "23505") {
      const existing = await findPurchaseOrderByStripeIds({
        stripe_session_id: record.stripe_session_id,
        stripe_invoice_id: record.stripe_invoice_id,
      });
      if (existing) return existing;
    }
    throw error;
  }
  return mapOrder(data as Record<string, unknown>);
}

export async function createPurchaseOrder(input: PurchaseOrderDraftInput): Promise<{
  order: PurchaseOrderRecord;
  created: boolean;
}> {
  const existing = await findPurchaseOrderByStripeIds({
    stripe_session_id: input.stripe_session_id,
    stripe_invoice_id: input.stripe_invoice_id,
  });
  if (existing) return { order: existing, created: false };

  const vendor = await resolveDefaultVendor(input.vendor_id);
  const costs = vendorCostSnapshotFromSubmission(await latestApprovedVendorCosts().catch(() => null));
  const lineItems = buildLineItems(input.items, costs);
  if (!lineItems.length) {
    throw new Error("A purchase order needs at least one line item.");
  }
  const freight = Math.max(0, Math.round(input.freight_cents ?? 0));
  const totals = totalsFromLines(lineItems, freight);
  const issueDate = input.issue_date ?? new Date();
  const paymentTerms = input.payment_terms?.trim() || vendor.payment_terms || DEFAULT_PAYMENT_TERMS;
  const now = issueDate.toISOString();
  const year = issueDate.getUTCFullYear();

  let lastError: unknown;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const poNumber = await allocatePoNumber(year);
    const record: PurchaseOrderRecord = {
      id: randomUUID(),
      po_number: poNumber,
      order_id: input.order_id ?? input.stripe_session_id ?? input.stripe_invoice_id ?? null,
      stripe_session_id: input.stripe_session_id ?? null,
      stripe_invoice_id: input.stripe_invoice_id ?? null,
      stripe_subscription_id: input.stripe_subscription_id ?? null,
      vendor_id: /^[0-9a-f-]{36}$/i.test(vendor.id) ? vendor.id : isPurchaseOrderDbConfigured() ? null : vendor.id,
      vendor_name: input.vendor_name?.trim() || vendor.name,
      vendor_email: input.vendor_email?.trim() || vendor.email,
      status: "draft",
      ship_to: input.ship_to ?? {},
      line_items: lineItems,
      subtotal_cents: totals.subtotal_cents,
      freight_cents: totals.freight_cents,
      total_cents: totals.total_cents,
      payment_terms: paymentTerms,
      due_date: dueDateForTerms(issueDate, paymentTerms),
      mercury_payment_ref: null,
      drive_file_id: null,
      drive_web_view_link: null,
      resend_email_id: null,
      sent_at: null,
      paid_at: null,
      notes: input.notes ?? null,
      created_at: now,
      updated_at: now,
    };
    try {
      const order = await insertPurchaseOrder(record);
      return { order, created: order.id === record.id };
    } catch (error) {
      lastError = error;
      const existingAfterRace = await findPurchaseOrderByStripeIds({
        stripe_session_id: input.stripe_session_id,
        stripe_invoice_id: input.stripe_invoice_id,
      });
      if (existingAfterRace) return { order: existingAfterRace, created: false };
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Unable to allocate a purchase order number.");
}

export async function updatePurchaseOrder(id: string, patch: PurchaseOrderPatch): Promise<PurchaseOrderRecord> {
  const existing = await getPurchaseOrder(id);
  if (!existing) throw new Error("Purchase order not found.");

  const definedPatch = Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined)
  ) as PurchaseOrderPatch;
  const next: PurchaseOrderRecord = {
    ...existing,
    ...definedPatch,
    status: definedPatch.status ?? existing.status,
    payment_terms: definedPatch.payment_terms ?? existing.payment_terms,
    due_date: definedPatch.due_date === undefined ? existing.due_date : definedPatch.due_date,
    updated_at: new Date().toISOString(),
  };
  if (definedPatch.payment_terms && definedPatch.due_date === undefined) {
    next.due_date = dueDateForTerms(new Date(existing.created_at), definedPatch.payment_terms);
  }
  if (definedPatch.freight_cents != null) {
    const totals = totalsFromLines(existing.line_items, definedPatch.freight_cents);
    next.freight_cents = totals.freight_cents;
    next.total_cents = totals.total_cents;
  }
  if (next.status === "paid" && !next.paid_at) next.paid_at = new Date().toISOString();
  if (next.status === "sent" && !next.sent_at) next.sent_at = new Date().toISOString();

  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.orders.findIndex((order) => order.id === existing.id);
    if (index >= 0) store.orders[index] = next;
    return next;
  }
  const { data, error } = await client
    .from("vendor_purchase_orders")
    .update({
      status: next.status,
      payment_terms: next.payment_terms,
      due_date: next.due_date,
      mercury_payment_ref: next.mercury_payment_ref,
      drive_file_id: next.drive_file_id,
      drive_web_view_link: next.drive_web_view_link,
      notes: next.notes,
      freight_cents: next.freight_cents,
      total_cents: next.total_cents,
      vendor_email: next.vendor_email,
      resend_email_id: next.resend_email_id,
      sent_at: next.sent_at,
      paid_at: next.paid_at,
      updated_at: next.updated_at,
    })
    .eq("id", existing.id)
    .select("*")
    .single();
  if (error) throw error;
  return mapOrder(data as Record<string, unknown>);
}

export async function applyQuotedVendorCosts(
  id: string,
  input: {
    vendor_wire_cost_cents?: number | null;
    vendor_freight_cost_cents?: number | null;
    vendor_delivered_cost_cents?: number | null;
  }
): Promise<PurchaseOrderRecord> {
  const existing = await getPurchaseOrder(id);
  if (!existing) throw new Error("Purchase order not found.");
  const freight = Math.max(0, Math.round(input.vendor_freight_cost_cents ?? existing.freight_cents ?? 0));
  const delivered = input.vendor_delivered_cost_cents != null ? Math.max(0, Math.round(input.vendor_delivered_cost_cents)) : null;
  const wire =
    input.vendor_wire_cost_cents != null
      ? Math.max(0, Math.round(input.vendor_wire_cost_cents))
      : delivered != null
        ? Math.max(0, delivered - freight)
        : existing.subtotal_cents;
  const qtyTotal = existing.line_items.reduce((sum, item) => sum + Math.max(0, item.qty), 0) || 1;
  let allocated = 0;
  const lineItems = existing.line_items.map((item, index) => {
    const share =
      index === existing.line_items.length - 1
        ? Math.max(0, wire - allocated)
        : Math.round((wire * Math.max(0, item.qty)) / qtyTotal);
    allocated += share;
    const unit = item.qty > 0 ? Math.round(share / item.qty) : share;
    return {
      ...item,
      vendor_unit_cost_cents: unit,
      line_total_cents: share,
      cost_tbd: share === 0,
    };
  });
  const next: PurchaseOrderRecord = {
    ...existing,
    line_items: lineItems,
    subtotal_cents: wire,
    freight_cents: freight,
    total_cents: wire + freight,
    updated_at: new Date().toISOString(),
  };
  const client = db();
  if (!client) {
    const store = memoryDb();
    const index = store.orders.findIndex((order) => order.id === existing.id);
    if (index >= 0) store.orders[index] = next;
    return next;
  }
  const { data, error } = await client
    .from("vendor_purchase_orders")
    .update({
      line_items: next.line_items,
      subtotal_cents: next.subtotal_cents,
      freight_cents: next.freight_cents,
      total_cents: next.total_cents,
      updated_at: next.updated_at,
    })
    .eq("id", existing.id)
    .select("*")
    .single();
  if (error) throw error;
  return mapOrder(data as Record<string, unknown>);
}

export function parseCheckoutMetadataItems(metadata: Record<string, string> | null | undefined): Array<{
  sku: string;
  quantity: number;
}> {
  const items: Array<{ sku: string; quantity: number }> = [];
  try {
    const parsed = JSON.parse(metadata?.items || "[]") as Array<{ sku?: string; quantity?: number }>;
    if (Array.isArray(parsed)) {
      for (const item of parsed) {
        if (item?.sku) items.push({ sku: String(item.sku), quantity: Number(item.quantity ?? 0) });
      }
    }
  } catch {
    // Fall through to compact sku/quantity metadata.
  }
  if (!items.length && metadata?.sku) {
    items.push({ sku: metadata.sku, quantity: Number(metadata.quantity ?? 0) });
  }
  return items.filter((item) => item.sku && item.quantity > 0);
}

function companyFromSession(session: Stripe.Checkout.Session): string | null {
  const field = session.custom_fields?.find((field) => field.key === "company_name");
  return field?.text?.value?.trim() || session.metadata?.company_name?.trim() || null;
}

export function shipToFromCheckoutSession(session: Stripe.Checkout.Session): PurchaseOrderShipTo {
  const shipping = session.collected_information?.shipping_details;
  const address = shipping?.address;
  return {
    name: shipping?.name || session.customer_details?.name || null,
    company: companyFromSession(session),
    line1: address?.line1 || null,
    line2: address?.line2 || null,
    city: address?.city || null,
    state: address?.state || null,
    postal_code: address?.postal_code || null,
    country: address?.country || null,
    phone: session.customer_details?.phone || null,
    delivery_notes: session.metadata?.delivery_notes || null,
  };
}

export function shipToFromInvoice(invoice: Stripe.Invoice): PurchaseOrderShipTo {
  const shipping = invoice.customer_shipping;
  const address = shipping?.address || invoice.customer_address;
  return {
    name: shipping?.name || invoice.customer_name || null,
    company: null,
    line1: address?.line1 || null,
    line2: address?.line2 || null,
    city: address?.city || null,
    state: address?.state || null,
    postal_code: address?.postal_code || null,
    country: address?.country || null,
    phone: invoice.customer_phone || null,
    delivery_notes: null,
  };
}

function itemsFromStripeLines(
  lines: Array<{ quantity?: number | null; description?: string | null; price?: { product?: unknown } | null; metadata?: Record<string, string> | null }>
): Array<{ sku: string; quantity: number; description?: string | null }> {
  const items: Array<{ sku: string; quantity: number; description?: string | null }> = [];
  for (const line of lines) {
    const product = line.price?.product;
    const productMeta =
      product && typeof product === "object" && "metadata" in product
        ? ((product as { metadata?: Record<string, string> }).metadata ?? {})
        : {};
    const sku = productMeta.sku || line.metadata?.sku || "";
    const quantity = Number(line.quantity ?? 0);
    if (sku && quantity > 0) {
      items.push({ sku, quantity, description: line.description });
    }
  }
  return items;
}

export async function createPurchaseOrderFromCheckoutSession(
  session: Stripe.Checkout.Session
): Promise<{ order: PurchaseOrderRecord; created: boolean } | null> {
  if (session.payment_status !== "paid" && session.payment_status !== "no_payment_required") {
    return null;
  }
  const stripe = getStripe();
  let hydrated = session;
  if (stripe) {
    try {
      hydrated = await stripe.checkout.sessions.retrieve(session.id, {
        expand: ["line_items.data.price.product"],
      });
    } catch (error) {
      console.error("Unable to expand checkout session for PO", error);
    }
  }

  const lineItems = hydrated.line_items?.data
    ? itemsFromStripeLines(
        hydrated.line_items.data.map((line) => ({
          quantity: line.quantity,
          description: line.description,
          price: line.price
            ? { product: line.price.product as unknown }
            : null,
        }))
      )
    : [];
  const items = lineItems.length ? lineItems : parseCheckoutMetadataItems(hydrated.metadata);
  if (!items.length) return null;

  const freight =
    asNumber(hydrated.shipping_cost?.amount_total) ??
    asNumber(hydrated.total_details?.amount_shipping) ??
    0;
  const subscriptionId =
    typeof hydrated.subscription === "string" ? hydrated.subscription : hydrated.subscription?.id || null;
  const invoiceId = typeof hydrated.invoice === "string" ? hydrated.invoice : hydrated.invoice?.id || null;

  return createPurchaseOrder({
    items,
    ship_to: shipToFromCheckoutSession(hydrated),
    freight_cents: freight ?? 0,
    stripe_session_id: hydrated.id,
    stripe_invoice_id: invoiceId,
    stripe_subscription_id: subscriptionId,
    order_id: hydrated.id,
    notes: hydrated.mode === "subscription" ? "Auto-generated from recurring Stripe Checkout." : "Auto-generated from paid Stripe Checkout.",
  });
}

function invoiceSubscriptionId(invoice: Stripe.Invoice): string | null {
  const subscription = invoice.parent?.subscription_details?.subscription;
  if (!subscription) return null;
  return typeof subscription === "string" ? subscription : subscription.id;
}

export async function createPurchaseOrderFromInvoice(
  invoice: Stripe.Invoice
): Promise<{ order: PurchaseOrderRecord; created: boolean } | null> {
  const existingByInvoice = await findPurchaseOrderByStripeIds({ stripe_invoice_id: invoice.id });
  if (existingByInvoice) return { order: existingByInvoice, created: false };

  const subscriptionId = invoiceSubscriptionId(invoice);
  const billingReason = invoice.billing_reason;
  if (subscriptionId && billingReason === "subscription_create") {
    const existing = await findPurchaseOrderBySubscription(subscriptionId);
    if (existing) {
      if (!existing.stripe_invoice_id) {
        const updated = await updatePurchaseOrder(existing.id, {});
        const client = db();
        if (!client) {
          existing.stripe_invoice_id = invoice.id;
          existing.updated_at = new Date().toISOString();
          return { order: existing, created: false };
        }
        await client
          .from("vendor_purchase_orders")
          .update({ stripe_invoice_id: invoice.id, updated_at: new Date().toISOString() })
          .eq("id", existing.id);
        return { order: { ...updated, stripe_invoice_id: invoice.id }, created: false };
      }
      return { order: existing, created: false };
    }
  }

  const stripe = getStripe();
  let metadata: Record<string, string> = {};
  if (subscriptionId && stripe) {
    try {
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      metadata = (subscription.metadata || {}) as Record<string, string>;
    } catch (error) {
      console.error("Unable to load subscription metadata for PO", error);
    }
  }

  const invoiceLines = invoice.lines?.data ?? [];
  const lineItems = itemsFromStripeLines(
    invoiceLines.map((line) => ({
      quantity: line.quantity,
      description: line.description,
      metadata: (line.metadata || {}) as Record<string, string>,
    }))
  );
  const items = lineItems.length ? lineItems : parseCheckoutMetadataItems(metadata);
  if (!items.length) return null;

  return createPurchaseOrder({
    items,
    ship_to: shipToFromInvoice(invoice),
    freight_cents: 0,
    stripe_invoice_id: invoice.id,
    stripe_subscription_id: subscriptionId,
    order_id: invoice.id,
    notes:
      billingReason === "subscription_cycle"
        ? "Auto-generated from paid recurring Stripe invoice."
        : "Auto-generated from paid Stripe invoice.",
  });
}

export function summarizePurchaseOrders(orders: PurchaseOrderRecord[], now = new Date()) {
  const month = now.getUTCMonth();
  const year = now.getUTCFullYear();
  const draftCount = orders.filter((order) => order.status === "draft").length;
  const openAp = orders.filter((order) => order.status === "sent" || order.status === "scheduled_mercury");
  const openApTotalCents = openAp.reduce((sum, order) => sum + order.total_cents, 0);
  const scheduledCount = orders.filter((order) => order.status === "scheduled_mercury").length;
  const paidMtdCents = orders
    .filter((order) => {
      if (order.status !== "paid" || !order.paid_at) return false;
      const paid = new Date(order.paid_at);
      return paid.getUTCMonth() === month && paid.getUTCFullYear() === year;
    })
    .reduce((sum, order) => sum + order.total_cents, 0);
  return {
    draftCount,
    openApCount: openAp.length,
    openApTotalCents,
    scheduledCount,
    paidMtdCents,
  };
}

export type PurchaseOrderNavRow = {
  status: string | null;
};

/** Lightweight PO rows for admin nav badges. */
export async function listPurchaseOrderNavRows(): Promise<PurchaseOrderNavRow[]> {
  const client = db();
  if (!client) {
    return memoryDb().orders.map((order) => ({ status: order.status }));
  }
  const { data, error } = await client.from("vendor_purchase_orders").select("status");
  if (error) throw error;
  return (data ?? []).map((row) => ({
    status: row.status == null ? null : String(row.status),
  }));
}

export type VendorNavRow = {
  onboarding_status: string | null;
};

/** Lightweight vendor rows for admin nav badges. */
export async function listVendorNavRows(): Promise<VendorNavRow[]> {
  const vendors = await listAllVendors();
  return vendors.map((vendor) => ({ onboarding_status: vendor.onboarding_status }));
}
