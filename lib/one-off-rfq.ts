/**
 * One-off RFQ store: buyer magic links, blinded vendor invites, and admin comparison.
 * Public vendor views never include buyer name, company, email, or street address.
 */
import { randomBytes, randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { buyerMagicLink, vendorMagicLink } from "@/lib/fvwire-host";
import { listAllVendors, type VendorRecord } from "@/lib/purchase-orders";
import {
  getLineSpecs,
  isRfqWireType,
  lineLandedCost,
  parseNum,
  RFQ_CADENCES,
  RFQ_FINISHES,
  RFQ_GAUGES,
  RFQ_SIZE_OPTIONS,
  RFQ_UNIT_OPTIONS,
  sellFromLanded,
  type RfqCadence,
  type RfqFinish,
  type RfqGauge,
  type RfqWireType,
} from "@/lib/rfq-pallet";

export const RFQ_BRANDS = ["fvwire", "bandit"] as const;
export type RfqBrand = (typeof RFQ_BRANDS)[number];

export const RFQ_STATUSES = ["draft", "buyer_submitted", "vendors_invited", "quoted", "closed"] as const;
export type RfqStatus = (typeof RFQ_STATUSES)[number];

export const RFQ_INVITE_STATUSES = ["pending", "submitted"] as const;
export type RfqInviteStatus = (typeof RFQ_INVITE_STATUSES)[number];

export const BUYER_RFQ_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const VENDOR_RFQ_TTL_MS = 14 * 24 * 60 * 60 * 1000;
export const RFQ_TOKEN_HEX_LENGTH = 48;

export type RfqRequestRecord = {
  id: string;
  rfq_number: string;
  brand: RfqBrand;
  buyer_token: string;
  buyer_name: string | null;
  buyer_company: string | null;
  buyer_email: string | null;
  status: RfqStatus;
  valid_days: number;
  notes: string | null;
  expires_at: string;
  submitted_at: string | null;
  created_at: string;
  updated_at: string;
};

export type RfqLineItemRecord = {
  id: string;
  rfq_id: string;
  line_order: number;
  wire_type: string;
  gauge: string;
  finish: string;
  size_spec: string;
  unit: string;
  qty: number;
  est_weight_lb: number | null;
  full_pallet_qty: number | null;
  dest_zip: string;
  dest_city: string | null;
  cadence: string;
  created_at: string;
};

export type RfqVendorInviteRecord = {
  id: string;
  rfq_id: string;
  vendor_id: string | null;
  vendor_name: string;
  vendor_email: string | null;
  vendor_token: string;
  status: RfqInviteStatus;
  submitted_at: string | null;
  expires_at: string;
  created_at: string;
};

export type RfqVendorLineQuoteRecord = {
  id: string;
  invite_id: string;
  line_item_id: string;
  unit_price: number | null;
  price_basis: string | null;
  ship_from_zip: string | null;
  freight_usd: number | null;
  lead_time: string | null;
  notes: string | null;
  updated_at: string;
};

export type RfqLineInput = {
  id?: string;
  wire_type: string;
  gauge: string;
  finish: string;
  size_spec: string;
  unit: string;
  qty: number | string;
  dest_zip: string;
  dest_city?: string | null;
  cadence?: string;
};

export type BuyerRfqPublicView = {
  rfq_number: string;
  brand: RfqBrand;
  status: RfqStatus;
  valid_days: number;
  notes: string | null;
  expires_at: string;
  submitted_at: string | null;
  editable: boolean;
  buyer_name: string;
  buyer_company: string;
  buyer_email: string;
  lines: Array<RfqLineItemRecord & { specs: ReturnType<typeof getLineSpecs> }>;
};

export type VendorRfqPublicLine = {
  id: string;
  line_order: number;
  wire_spec: string;
  volume_pallet_fill: string;
  ship_to: string;
  price_basis: string;
  billing_units: number;
  unit_price: string;
  ship_from_zip: string;
  freight_usd: string;
  lead_time: string;
  notes: string;
};

export type VendorRfqPublicView = {
  rfq_number: string;
  brand: RfqBrand;
  valid_days: number;
  receiving: string;
  vendor_name: string;
  status: RfqInviteStatus;
  expires_at: string;
  submitted_at: string | null;
  lines: VendorRfqPublicLine[];
};

export type AdminRfqListItem = RfqRequestRecord & {
  line_count: number;
  invite_count: number;
  submitted_invite_count: number;
  buyer_url: string;
};

export type AdminVendorQuoteView = {
  invite: RfqVendorInviteRecord & { vendor_url: string };
  quotes: RfqVendorLineQuoteRecord[];
  material_total: number;
  freight_total: number;
  landed_total: number;
};

export type AdminRfqDetail = {
  rfq: RfqRequestRecord;
  buyer_url: string;
  lines: Array<RfqLineItemRecord & { specs: ReturnType<typeof getLineSpecs> }>;
  vendors: AdminVendorQuoteView[];
  available_vendors: Array<Pick<VendorRecord, "id" | "name" | "email" | "contact_name" | "onboarding_status" | "active">>;
};

const BUYER_PRIVATE_KEYS = ["buyer_name", "buyer_company", "buyer_email", "buyer_token"] as const;

type MemoryDb = {
  requests: RfqRequestRecord[];
  lines: RfqLineItemRecord[];
  invites: RfqVendorInviteRecord[];
  quotes: RfqVendorLineQuoteRecord[];
  forceMemory: boolean;
};

const globalStore = globalThis as typeof globalThis & { __banditOneOffRfqs?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditOneOffRfqs) {
    globalStore.__banditOneOffRfqs = { requests: [], lines: [], invites: [], quotes: [], forceMemory: false };
  }
  return globalStore.__banditOneOffRfqs;
}

export function resetOneOffRfqStoreForTests(): void {
  globalStore.__banditOneOffRfqs = { requests: [], lines: [], invites: [], quotes: [], forceMemory: true };
}

export function isOneOffRfqDbConfigured(): boolean {
  if (memoryDb().forceMemory) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isOneOffRfqDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function generateRfqToken(): string {
  return randomBytes(RFQ_TOKEN_HEX_LENGTH / 2).toString("hex");
}

export function isRfqToken(value: string | null | undefined): boolean {
  return Boolean(value && /^[a-f0-9]{48}$/i.test(value.trim()));
}

function nowIso(): string {
  return new Date().toISOString();
}

function plusMs(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

function isExpired(iso: string | null | undefined): boolean {
  if (!iso) return false;
  return new Date(iso).getTime() < Date.now();
}

function asBrand(value: unknown): RfqBrand {
  return value === "bandit" ? "bandit" : "fvwire";
}

function asStatus(value: unknown): RfqStatus {
  return (RFQ_STATUSES as readonly string[]).includes(String(value)) ? (value as RfqStatus) : "draft";
}

function asInviteStatus(value: unknown): RfqInviteStatus {
  return value === "submitted" ? "submitted" : "pending";
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function mapRequest(row: Record<string, unknown>): RfqRequestRecord {
  return {
    id: String(row.id ?? randomUUID()),
    rfq_number: String(row.rfq_number ?? ""),
    brand: asBrand(row.brand),
    buyer_token: String(row.buyer_token ?? ""),
    buyer_name: row.buyer_name == null || row.buyer_name === "" ? null : String(row.buyer_name),
    buyer_company: row.buyer_company == null || row.buyer_company === "" ? null : String(row.buyer_company),
    buyer_email: row.buyer_email == null || row.buyer_email === "" ? null : String(row.buyer_email),
    status: asStatus(row.status),
    valid_days: Math.max(1, Math.round(asNumber(row.valid_days) ?? 10)),
    notes: row.notes == null || row.notes === "" ? null : String(row.notes),
    expires_at: String(row.expires_at ?? plusMs(BUYER_RFQ_TTL_MS)),
    submitted_at: row.submitted_at ? String(row.submitted_at) : null,
    created_at: String(row.created_at ?? nowIso()),
    updated_at: String(row.updated_at ?? nowIso()),
  };
}

function mapLine(row: Record<string, unknown>): RfqLineItemRecord {
  return {
    id: String(row.id ?? randomUUID()),
    rfq_id: String(row.rfq_id),
    line_order: Math.max(1, Math.round(asNumber(row.line_order) ?? 1)),
    wire_type: String(row.wire_type ?? "Single-Loop Ties"),
    gauge: String(row.gauge ?? "13 GA"),
    finish: String(row.finish ?? "Galvanized"),
    size_spec: String(row.size_spec ?? "14 ft"),
    unit: String(row.unit ?? "Bundles (250)"),
    qty: asNumber(row.qty) ?? 0,
    est_weight_lb: asNumber(row.est_weight_lb),
    full_pallet_qty: asNumber(row.full_pallet_qty) == null ? null : Math.round(asNumber(row.full_pallet_qty)!),
    dest_zip: String(row.dest_zip ?? ""),
    dest_city: row.dest_city == null || row.dest_city === "" ? null : String(row.dest_city),
    cadence: String(row.cadence ?? "One-Time"),
    created_at: String(row.created_at ?? nowIso()),
  };
}

function mapInvite(row: Record<string, unknown>): RfqVendorInviteRecord {
  return {
    id: String(row.id ?? randomUUID()),
    rfq_id: String(row.rfq_id),
    vendor_id: row.vendor_id == null || row.vendor_id === "" ? null : String(row.vendor_id),
    vendor_name: String(row.vendor_name ?? "Vendor"),
    vendor_email: row.vendor_email == null || row.vendor_email === "" ? null : String(row.vendor_email),
    vendor_token: String(row.vendor_token ?? ""),
    status: asInviteStatus(row.status),
    submitted_at: row.submitted_at ? String(row.submitted_at) : null,
    expires_at: String(row.expires_at ?? plusMs(VENDOR_RFQ_TTL_MS)),
    created_at: String(row.created_at ?? nowIso()),
  };
}

function mapQuote(row: Record<string, unknown>): RfqVendorLineQuoteRecord {
  return {
    id: String(row.id ?? randomUUID()),
    invite_id: String(row.invite_id),
    line_item_id: String(row.line_item_id),
    unit_price: asNumber(row.unit_price),
    price_basis: row.price_basis == null || row.price_basis === "" ? null : String(row.price_basis),
    ship_from_zip: row.ship_from_zip == null || row.ship_from_zip === "" ? null : String(row.ship_from_zip),
    freight_usd: asNumber(row.freight_usd),
    lead_time: row.lead_time == null || row.lead_time === "" ? null : String(row.lead_time),
    notes: row.notes == null || row.notes === "" ? null : String(row.notes),
    updated_at: String(row.updated_at ?? nowIso()),
  };
}

function specsForLine(line: RfqLineItemRecord) {
  return getLineSpecs({
    wireType: line.wire_type,
    gauge: line.gauge,
    finish: line.finish,
    sizeSpec: line.size_spec,
    unit: line.unit,
    qty: line.qty,
    destZip: line.dest_zip,
    destCity: line.dest_city,
    cadence: line.cadence,
  });
}

function decorateLine(line: RfqLineItemRecord) {
  return { ...line, specs: specsForLine(line) };
}

function nextRfqNumber(brand: RfqBrand, existing: string[]): string {
  const prefix = brand === "bandit" ? "BW-RFQ-" : "FV-RFQ-";
  let max = 1000;
  for (const value of existing) {
    const match = new RegExp(`^${prefix}(\\d+)$`).exec(value);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}${max + 1}`;
}

function buyerEditable(status: RfqStatus): boolean {
  return status === "draft" || status === "buyer_submitted";
}

function normalizeZip(value: unknown): string {
  return String(value ?? "").replace(/[^\d]/g, "").slice(0, 5);
}

function sanitizeLineInput(input: RfqLineInput, index: number): Omit<RfqLineItemRecord, "id" | "rfq_id" | "created_at"> {
  const wireType = isRfqWireType(input.wire_type) ? input.wire_type : "Single-Loop Ties";
  const gauge = (RFQ_GAUGES as readonly string[]).includes(input.gauge) ? input.gauge : "13 GA";
  const finish = (RFQ_FINISHES as readonly string[]).includes(input.finish) ? input.finish : "Galvanized";
  const sizeOptions = RFQ_SIZE_OPTIONS[wireType];
  const unitOptions = RFQ_UNIT_OPTIONS[wireType];
  const sizeSpec = sizeOptions.includes(input.size_spec) ? input.size_spec : sizeOptions[0];
  const unit = unitOptions.includes(input.unit) ? input.unit : unitOptions[0];
  const qty = Math.max(0, parseNum(input.qty, 0));
  const destZip = normalizeZip(input.dest_zip);
  const cadence = (RFQ_CADENCES as readonly string[]).includes(String(input.cadence || ""))
    ? String(input.cadence)
    : "One-Time";
  const specs = getLineSpecs({ wireType, gauge, finish, sizeSpec, unit, qty });
  return {
    line_order: index + 1,
    wire_type: wireType,
    gauge,
    finish,
    size_spec: sizeSpec,
    unit,
    qty,
    est_weight_lb: specs.grossLb,
    full_pallet_qty: specs.fullPalletQty,
    dest_zip: destZip,
    dest_city: input.dest_city ? String(input.dest_city).trim() : null,
    cadence,
  };
}

async function loadRequestById(id: string): Promise<RfqRequestRecord | null> {
  const client = db();
  if (!client) return memoryDb().requests.find((row) => row.id === id) ?? null;
  const { data, error } = await client.from("rfq_requests").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? mapRequest(data as Record<string, unknown>) : null;
}

async function loadRequestByBuyerToken(token: string): Promise<RfqRequestRecord | null> {
  const client = db();
  if (!client) return memoryDb().requests.find((row) => row.buyer_token === token) ?? null;
  const { data, error } = await client.from("rfq_requests").select("*").eq("buyer_token", token).maybeSingle();
  if (error) throw error;
  return data ? mapRequest(data as Record<string, unknown>) : null;
}

async function loadInviteByToken(token: string): Promise<RfqVendorInviteRecord | null> {
  const client = db();
  if (!client) return memoryDb().invites.find((row) => row.vendor_token === token) ?? null;
  const { data, error } = await client.from("rfq_vendor_invites").select("*").eq("vendor_token", token).maybeSingle();
  if (error) throw error;
  return data ? mapInvite(data as Record<string, unknown>) : null;
}

async function loadLines(rfqId: string): Promise<RfqLineItemRecord[]> {
  const client = db();
  if (!client) {
    return memoryDb()
      .lines.filter((row) => row.rfq_id === rfqId)
      .sort((a, b) => a.line_order - b.line_order);
  }
  const { data, error } = await client.from("rfq_line_items").select("*").eq("rfq_id", rfqId).order("line_order");
  if (error) throw error;
  return (data ?? []).map((row) => mapLine(row as Record<string, unknown>));
}

async function loadInvites(rfqId: string): Promise<RfqVendorInviteRecord[]> {
  const client = db();
  if (!client) return memoryDb().invites.filter((row) => row.rfq_id === rfqId);
  const { data, error } = await client.from("rfq_vendor_invites").select("*").eq("rfq_id", rfqId).order("created_at");
  if (error) throw error;
  return (data ?? []).map((row) => mapInvite(row as Record<string, unknown>));
}

async function loadQuotesForInvites(inviteIds: string[]): Promise<RfqVendorLineQuoteRecord[]> {
  if (!inviteIds.length) return [];
  const client = db();
  if (!client) return memoryDb().quotes.filter((row) => inviteIds.includes(row.invite_id));
  const { data, error } = await client.from("rfq_vendor_line_quotes").select("*").in("invite_id", inviteIds);
  if (error) throw error;
  return (data ?? []).map((row) => mapQuote(row as Record<string, unknown>));
}

async function saveRequest(record: RfqRequestRecord): Promise<RfqRequestRecord> {
  const client = db();
  if (!client) {
    const idx = memoryDb().requests.findIndex((row) => row.id === record.id);
    if (idx >= 0) memoryDb().requests[idx] = record;
    else memoryDb().requests.push(record);
    return record;
  }
  const { data, error } = await client.from("rfq_requests").upsert(record).select("*").single();
  if (error) throw error;
  return mapRequest(data as Record<string, unknown>);
}

async function replaceLines(rfqId: string, lines: RfqLineItemRecord[]): Promise<void> {
  const client = db();
  if (!client) {
    memoryDb().lines = memoryDb().lines.filter((row) => row.rfq_id !== rfqId).concat(lines);
    return;
  }
  const { error: deleteError } = await client.from("rfq_line_items").delete().eq("rfq_id", rfqId);
  if (deleteError) throw deleteError;
  if (!lines.length) return;
  const { error } = await client.from("rfq_line_items").insert(lines);
  if (error) throw error;
}

async function saveInvite(record: RfqVendorInviteRecord): Promise<RfqVendorInviteRecord> {
  const client = db();
  if (!client) {
    const idx = memoryDb().invites.findIndex((row) => row.id === record.id);
    if (idx >= 0) memoryDb().invites[idx] = record;
    else memoryDb().invites.push(record);
    return record;
  }
  const { data, error } = await client.from("rfq_vendor_invites").upsert(record).select("*").single();
  if (error) throw error;
  return mapInvite(data as Record<string, unknown>);
}

async function upsertQuote(record: RfqVendorLineQuoteRecord): Promise<void> {
  const client = db();
  if (!client) {
    const idx = memoryDb().quotes.findIndex(
      (row) => row.invite_id === record.invite_id && row.line_item_id === record.line_item_id
    );
    if (idx >= 0) memoryDb().quotes[idx] = { ...record, id: memoryDb().quotes[idx].id };
    else memoryDb().quotes.push(record);
    return;
  }
  const { data: existing } = await client
    .from("rfq_vendor_line_quotes")
    .select("id")
    .eq("invite_id", record.invite_id)
    .eq("line_item_id", record.line_item_id)
    .maybeSingle();
  const payload = existing?.id ? { ...record, id: String(existing.id) } : record;
  const { error } = await client.from("rfq_vendor_line_quotes").upsert(payload, { onConflict: "invite_id,line_item_id" });
  if (error) throw error;
}

export async function lookupRfqBrandByPublicToken(token: string): Promise<RfqBrand | null> {
  if (!isRfqToken(token)) return null;
  const buyer = await loadRequestByBuyerToken(token);
  if (buyer) return buyer.brand;
  const invite = await loadInviteByToken(token);
  if (!invite) return null;
  const rfq = await loadRequestById(invite.rfq_id);
  return rfq?.brand ?? null;
}

export async function listAdminRfqs(origin?: string): Promise<AdminRfqListItem[]> {
  const client = db();
  let requests: RfqRequestRecord[] = [];
  if (!client) {
    requests = [...memoryDb().requests].sort((a, b) => b.created_at.localeCompare(a.created_at));
  } else {
    const { data, error } = await client.from("rfq_requests").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    requests = (data ?? []).map((row) => mapRequest(row as Record<string, unknown>));
  }
  const items: AdminRfqListItem[] = [];
  for (const rfq of requests) {
    const [lines, invites] = await Promise.all([loadLines(rfq.id), loadInvites(rfq.id)]);
    items.push({
      ...rfq,
      line_count: lines.length,
      invite_count: invites.length,
      submitted_invite_count: invites.filter((invite) => invite.status === "submitted").length,
      buyer_url: buyerMagicLink(rfq.brand, rfq.buyer_token, origin),
    });
  }
  return items;
}

export async function createAdminRfq(input: {
  brand?: unknown;
  buyer_name?: unknown;
  buyer_company?: unknown;
  buyer_email?: unknown;
  notes?: unknown;
  lines?: RfqLineInput[];
  origin?: string;
}): Promise<AdminRfqDetail> {
  const brand = asBrand(input.brand);
  const existing = await listAdminRfqs();
  const created: RfqRequestRecord = {
    id: randomUUID(),
    rfq_number: nextRfqNumber(
      brand,
      existing.map((row) => row.rfq_number)
    ),
    brand,
    buyer_token: generateRfqToken(),
    buyer_name: input.buyer_name ? String(input.buyer_name).trim() : null,
    buyer_company: input.buyer_company ? String(input.buyer_company).trim() : null,
    buyer_email: input.buyer_email ? String(input.buyer_email).trim() : null,
    status: "draft",
    valid_days: 10,
    notes: input.notes ? String(input.notes).trim() : null,
    expires_at: plusMs(BUYER_RFQ_TTL_MS),
    submitted_at: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  await saveRequest(created);
  const rawLines = Array.isArray(input.lines) ? input.lines : [];
  if (rawLines.length) {
    const lines = rawLines.map((line, index) => ({
      id: randomUUID(),
      rfq_id: created.id,
      created_at: nowIso(),
      ...sanitizeLineInput(line, index),
    }));
    await replaceLines(created.id, lines);
  }
  return (await getAdminRfqDetail(created.id, input.origin))!;
}

export async function getAdminRfqDetail(id: string, origin?: string): Promise<AdminRfqDetail | null> {
  const rfq = await loadRequestById(id);
  if (!rfq) return null;
  const [lines, invites, vendors] = await Promise.all([loadLines(rfq.id), loadInvites(rfq.id), listAllVendors()]);
  const quotes = await loadQuotesForInvites(invites.map((invite) => invite.id));
  const decorated = lines.map(decorateLine);
  const vendorViews: AdminVendorQuoteView[] = invites.map((invite) => {
    const inviteQuotes = quotes.filter((quote) => quote.invite_id === invite.id);
    let material = 0;
    let freight = 0;
    for (const line of decorated) {
      const quote = inviteQuotes.find((row) => row.line_item_id === line.id);
      const landed = lineLandedCost(line.specs.billingUnits, quote?.unit_price ?? 0, quote?.freight_usd ?? 0);
      material += landed.material;
      freight += landed.freight;
    }
    return {
      invite: { ...invite, vendor_url: vendorMagicLink(rfq.brand, invite.vendor_token, origin) },
      quotes: inviteQuotes,
      material_total: material,
      freight_total: freight,
      landed_total: material + freight,
    };
  });
  return {
    rfq,
    buyer_url: buyerMagicLink(rfq.brand, rfq.buyer_token, origin),
    lines: decorated,
    vendors: vendorViews,
    available_vendors: vendors
      .filter((vendor) => vendor.active || vendor.onboarding_status === "pending" || vendor.onboarding_status === "approved")
      .map((vendor) => ({
        id: vendor.id,
        name: vendor.name,
        email: vendor.email,
        contact_name: vendor.contact_name,
        onboarding_status: vendor.onboarding_status,
        active: vendor.active,
      })),
  };
}

export async function inviteVendorsToRfq(
  rfqId: string,
  vendorIds: string[],
  origin?: string
): Promise<AdminRfqDetail> {
  const rfq = await loadRequestById(rfqId);
  if (!rfq) throw new Error("RFQ not found.");
  const vendors = await listAllVendors();
  const existing = await loadInvites(rfqId);
  for (const vendorId of vendorIds) {
    const vendor = vendors.find((row) => row.id === vendorId);
    if (!vendor) continue;
    if (existing.some((invite) => invite.vendor_id === vendor.id)) continue;
    await saveInvite({
      id: randomUUID(),
      rfq_id: rfqId,
      vendor_id: vendor.id,
      vendor_name: vendor.name,
      vendor_email: vendor.email,
      vendor_token: generateRfqToken(),
      status: "pending",
      submitted_at: null,
      expires_at: plusMs(VENDOR_RFQ_TTL_MS),
      created_at: nowIso(),
    });
  }
  if (rfq.status === "draft" || rfq.status === "buyer_submitted") {
    await saveRequest({ ...rfq, status: "vendors_invited", updated_at: nowIso() });
  }
  return (await getAdminRfqDetail(rfqId, origin))!;
}

export async function loadPublicBuyerRfq(token: string): Promise<BuyerRfqPublicView | null> {
  if (!isRfqToken(token)) return null;
  const rfq = await loadRequestByBuyerToken(token);
  if (!rfq || isExpired(rfq.expires_at) || rfq.status === "closed") return null;
  const lines = (await loadLines(rfq.id)).map(decorateLine);
  return {
    rfq_number: rfq.rfq_number,
    brand: rfq.brand,
    status: rfq.status,
    valid_days: rfq.valid_days,
    notes: rfq.notes,
    expires_at: rfq.expires_at,
    submitted_at: rfq.submitted_at,
    editable: buyerEditable(rfq.status),
    buyer_name: rfq.buyer_name ?? "",
    buyer_company: rfq.buyer_company ?? "",
    buyer_email: rfq.buyer_email ?? "",
    lines,
  };
}

export async function savePublicBuyerRfq(
  token: string,
  input: {
    buyer_name?: unknown;
    buyer_company?: unknown;
    buyer_email?: unknown;
    notes?: unknown;
    lines?: RfqLineInput[];
    submit?: boolean;
  }
): Promise<{ ok: true; view: BuyerRfqPublicView } | { ok: false; error: string; status: number }> {
  const rfq = isRfqToken(token) ? await loadRequestByBuyerToken(token) : null;
  if (!rfq || isExpired(rfq.expires_at) || rfq.status === "closed") {
    return { ok: false, error: "This quote link is invalid or has expired.", status: 404 };
  }
  if (!buyerEditable(rfq.status)) {
    return { ok: false, error: "This quote request is locked because vendors have already been invited.", status: 409 };
  }
  const linesInput = Array.isArray(input.lines) ? input.lines : [];
  if (!linesInput.length) return { ok: false, error: "Add at least one wire line item.", status: 400 };
  for (const [index, line] of linesInput.entries()) {
    if (!normalizeZip(line.dest_zip) || normalizeZip(line.dest_zip).length !== 5) {
      return { ok: false, error: `Line ${index + 1} needs a 5-digit ship-to ZIP.`, status: 400 };
    }
    if (parseNum(line.qty, 0) <= 0) {
      return { ok: false, error: `Line ${index + 1} needs a quantity greater than zero.`, status: 400 };
    }
  }
  const next: RfqRequestRecord = {
    ...rfq,
    buyer_name: input.buyer_name != null ? String(input.buyer_name).trim() || null : rfq.buyer_name,
    buyer_company: input.buyer_company != null ? String(input.buyer_company).trim() || null : rfq.buyer_company,
    buyer_email: input.buyer_email != null ? String(input.buyer_email).trim() || null : rfq.buyer_email,
    notes: input.notes != null ? String(input.notes).trim() || null : rfq.notes,
    status: input.submit ? "buyer_submitted" : rfq.status === "draft" ? "draft" : rfq.status,
    submitted_at: input.submit ? nowIso() : rfq.submitted_at,
    updated_at: nowIso(),
  };
  if (input.submit && (!next.buyer_name || !next.buyer_email)) {
    return { ok: false, error: "Enter a contact name and email before submitting.", status: 400 };
  }
  await saveRequest(next);
  await replaceLines(
    rfq.id,
    linesInput.map((line, index) => ({
      id: line.id && /^[0-9a-f-]{36}$/i.test(line.id) ? line.id : randomUUID(),
      rfq_id: rfq.id,
      created_at: nowIso(),
      ...sanitizeLineInput(line, index),
    }))
  );
  const view = await loadPublicBuyerRfq(token);
  return { ok: true, view: view! };
}

function shipToLabel(line: RfqLineItemRecord): string {
  const city = (line.dest_city || "").trim();
  return city ? `${city} ${line.dest_zip}` : line.dest_zip;
}

export function stripBuyerFields<T extends Record<string, unknown>>(payload: T): T {
  const clone = { ...payload };
  for (const key of BUYER_PRIVATE_KEYS) {
    delete clone[key];
  }
  delete clone.street;
  delete clone.delivery_address;
  delete clone.buyer;
  return clone;
}

export async function loadPublicVendorRfq(token: string): Promise<VendorRfqPublicView | null> {
  if (!isRfqToken(token)) return null;
  const invite = await loadInviteByToken(token);
  if (!invite || isExpired(invite.expires_at)) return null;
  const rfq = await loadRequestById(invite.rfq_id);
  if (!rfq || isExpired(rfq.expires_at) || rfq.status === "closed") return null;
  const lines = (await loadLines(rfq.id)).map(decorateLine);
  const quotes = await loadQuotesForInvites([invite.id]);
  const view: VendorRfqPublicView = {
    rfq_number: rfq.rfq_number,
    brand: rfq.brand,
    valid_days: rfq.valid_days,
    receiving: "Commercial dock + forklift, standard hours",
    vendor_name: invite.vendor_name,
    status: invite.status,
    expires_at: invite.expires_at,
    submitted_at: invite.submitted_at,
    lines: lines.map((line) => {
      const quote = quotes.find((row) => row.line_item_id === line.id);
      return {
        id: line.id,
        line_order: line.line_order,
        wire_spec: line.specs.summary,
        volume_pallet_fill: `${line.specs.qtySummary} · ${line.specs.grossLb.toLocaleString()} lb (${line.specs.fullPalletLabel})`,
        ship_to: shipToLabel(line),
        price_basis: line.specs.priceBasis,
        billing_units: line.specs.billingUnits,
        unit_price: quote?.unit_price != null ? String(quote.unit_price) : "",
        ship_from_zip: quote?.ship_from_zip ?? "",
        freight_usd: quote?.freight_usd != null ? String(quote.freight_usd) : "",
        lead_time: quote?.lead_time ?? "",
        notes: quote?.notes ?? "",
      };
    }),
  };
  return stripBuyerFields(view as unknown as Record<string, unknown>) as unknown as VendorRfqPublicView;
}

export async function submitPublicVendorRfq(
  token: string,
  input: { lines?: Array<Record<string, unknown>> }
): Promise<{ ok: true; view: VendorRfqPublicView } | { ok: false; error: string; status: number }> {
  const invite = isRfqToken(token) ? await loadInviteByToken(token) : null;
  if (!invite || isExpired(invite.expires_at)) {
    return { ok: false, error: "This quote link is invalid or has expired.", status: 404 };
  }
  const rfq = await loadRequestById(invite.rfq_id);
  if (!rfq || rfq.status === "closed") {
    return { ok: false, error: "This quote link is invalid or has expired.", status: 404 };
  }
  const lines = await loadLines(rfq.id);
  const submitted = Array.isArray(input.lines) ? input.lines : [];
  if (!submitted.length) return { ok: false, error: "Enter pricing for each line.", status: 400 };
  for (const line of lines) {
    const row = submitted.find((item) => String(item.id || item.line_item_id) === line.id);
    if (!row) return { ok: false, error: "Enter pricing for every line item.", status: 400 };
    const unitPrice = parseNum(row.unit_price as string, NaN);
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
      return { ok: false, error: `Enter a unit price for line ${line.line_order}.`, status: 400 };
    }
    const specs = specsForLine(line);
    await upsertQuote({
      id: randomUUID(),
      invite_id: invite.id,
      line_item_id: line.id,
      unit_price: unitPrice,
      price_basis: specs.priceBasis,
      ship_from_zip: normalizeZip(row.ship_from_zip) || null,
      freight_usd: row.freight_usd == null || row.freight_usd === "" ? 0 : parseNum(row.freight_usd as string, 0),
      lead_time: row.lead_time ? String(row.lead_time).trim() : null,
      notes: row.notes ? String(row.notes).trim() : null,
      updated_at: nowIso(),
    });
  }
  await saveInvite({ ...invite, status: "submitted", submitted_at: nowIso() });
  if (rfq.status !== "quoted") {
    await saveRequest({ ...rfq, status: "quoted", updated_at: nowIso() });
  }
  const view = await loadPublicVendorRfq(token);
  return { ok: true, view: view! };
}

export function buildBuyerQuoteSummary(detail: AdminRfqDetail, marginPct: number): string {
  const submitted = detail.vendors.filter((vendor) => vendor.invite.status === "submitted");
  const rows = detail.lines.map((line) => {
    let bestLanded = Number.POSITIVE_INFINITY;
    for (const vendor of submitted) {
      const quote = vendor.quotes.find((row) => row.line_item_id === line.id);
      if (!quote || quote.unit_price == null) continue;
      const landed = lineLandedCost(line.specs.billingUnits, quote.unit_price, quote.freight_usd ?? 0).landed;
      if (landed < bestLanded) bestLanded = landed;
    }
    const sell = Number.isFinite(bestLanded) ? sellFromLanded(bestLanded, marginPct) : 0;
    return { line, sell, landed: Number.isFinite(bestLanded) ? bestLanded : 0 };
  });
  const total = rows.reduce((sum, row) => sum + row.sell, 0);
  const brandName = detail.rfq.brand === "fvwire" ? "FV Wire" : "Bandit Wire";
  const lines = [
    `${brandName} 10-Day Delivered Quote`,
    detail.rfq.rfq_number,
    `Valid ${detail.rfq.valid_days} days · Commercial dock + forklift · Ex-tax`,
    "",
    ...rows.map(
      (row, index) =>
        `${index + 1}. ${row.line.specs.summary} — ${row.line.specs.qtySummary}\n   ${shipToLabel(row.line)}\n   Delivered: ${row.sell.toLocaleString("en-US", { style: "currency", currency: "USD" })}`
    ),
    "",
    `Total delivered: ${total.toLocaleString("en-US", { style: "currency", currency: "USD" })}`,
  ];
  return lines.join("\n");
}

export type { RfqWireType, RfqGauge, RfqFinish, RfqCadence };
