/**
 * Private persistence for per-vendor wholesale SKU prices.
 * Uses Supabase service role when configured; otherwise an in-process memory store.
 * Vendor costs and supplier names never leave authenticated admin routes.
 */
import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { listAllVendors, getVendor, type VendorRecord } from "@/lib/purchase-orders";
import { listVendorProfiles } from "@/lib/vendor-pricing-store";
import type { VendorPriceMapping } from "@/lib/vendor-price-sheet";
import type {
  Finish,
  NormalizedVendorPriceRow,
  PriceUnit,
  ProductType,
  QuantityTier,
} from "@/lib/vendor-price-sheet";

export type VendorSkuPriceStatus = "draft" | "active" | "archived";

export type VendorSkuPriceRecord = {
  id: string;
  vendor_id: string;
  import_batch_id: string | null;
  vendor_code: string | null;
  raw_description: string | null;
  catalog_sku: string | null;
  product_type: ProductType;
  finish: Finish;
  gauge: number | null;
  length_ft: number | null;
  pieces_per_bundle: number | null;
  weight_lb: number | null;
  bundles_per_pallet: number | null;
  original_price: number;
  original_unit: PriceUnit;
  quantity_tier: QuantityTier;
  normalized_price_per_lb: number | null;
  freight_terms: string | null;
  moq: string | null;
  effective_date: string | null;
  expires_at: string | null;
  source_filename: string | null;
  status: VendorSkuPriceStatus;
  warnings: unknown;
  suggested_fields: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type VendorPriceImportBatch = {
  id: string;
  vendor_id: string;
  source_filename: string | null;
  source_kind: "admin_upload" | "email" | "magic_link";
  effective_date: string | null;
  expires_at: string | null;
  notes: string | null;
  mapping: VendorPriceMapping | Record<string, unknown>;
  row_count: number;
  warning_count: number;
  status: VendorSkuPriceStatus;
  created_at: string;
  updated_at: string;
};

export type VendorPriceMappingRecord = {
  id: string;
  vendor_id: string;
  name: string;
  mapping: VendorPriceMapping;
  created_at: string;
  updated_at: string;
};

export type PricingVendorOption = {
  id: string;
  name: string;
  contactName: string | null;
  email: string | null;
  source: "vendors" | "pricing_profile";
};

type MemoryDb = {
  vendors: PricingVendorOption[];
  batches: VendorPriceImportBatch[];
  prices: VendorSkuPriceRecord[];
  mappings: VendorPriceMappingRecord[];
};

const globalStore = globalThis as typeof globalThis & { __banditVendorSkuPrices?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditVendorSkuPrices) {
    globalStore.__banditVendorSkuPrices = {
      vendors: [
        {
          id: "vendor-american-baling-products",
          name: "American Baling Products",
          contactName: "Amanda Darnold",
          email: null,
          source: "vendors",
        },
        {
          id: "vendor-accent-wire",
          name: "Accent Wire",
          contactName: "Leigh Ann Moore",
          email: null,
          source: "vendors",
        },
      ],
      batches: [],
      prices: [],
      mappings: [],
    };
  }
  return globalStore.__banditVendorSkuPrices;
}

export function resetVendorSkuPricesStoreForTests(): void {
  globalStore.__banditVendorSkuPrices = undefined;
}

function isDbConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function mapPrice(row: Record<string, unknown>): VendorSkuPriceRecord {
  return {
    id: String(row.id),
    vendor_id: String(row.vendor_id),
    import_batch_id: row.import_batch_id ? String(row.import_batch_id) : null,
    vendor_code: (row.vendor_code as string) ?? null,
    raw_description: (row.raw_description as string) ?? null,
    catalog_sku: (row.catalog_sku as string) ?? null,
    product_type: (row.product_type as ProductType) || "other",
    finish: (row.finish as Finish) || "unknown",
    gauge: asNumber(row.gauge),
    length_ft: asNumber(row.length_ft),
    pieces_per_bundle: asNumber(row.pieces_per_bundle) != null ? Number(row.pieces_per_bundle) : null,
    weight_lb: asNumber(row.weight_lb),
    bundles_per_pallet: asNumber(row.bundles_per_pallet) != null ? Number(row.bundles_per_pallet) : null,
    original_price: Number(row.original_price),
    original_unit: row.original_unit as PriceUnit,
    quantity_tier: (row.quantity_tier as QuantityTier) || "any",
    normalized_price_per_lb: asNumber(row.normalized_price_per_lb),
    freight_terms: (row.freight_terms as string) ?? null,
    moq: (row.moq as string) ?? null,
    effective_date: row.effective_date ? String(row.effective_date).slice(0, 10) : null,
    expires_at: row.expires_at ? String(row.expires_at).slice(0, 10) : null,
    source_filename: (row.source_filename as string) ?? null,
    status: (row.status as VendorSkuPriceStatus) || "draft",
    warnings: row.warnings ?? [],
    suggested_fields: (row.suggested_fields as Record<string, unknown>) ?? {},
    created_at: String(row.created_at ?? new Date().toISOString()),
    updated_at: String(row.updated_at ?? new Date().toISOString()),
  };
}

function vendorOptionFromRecord(vendor: VendorRecord): PricingVendorOption {
  return {
    id: vendor.id,
    name: vendor.name,
    contactName: vendor.contact_name,
    email: vendor.email,
    source: "vendors",
  };
}

export async function listPricingVendors(): Promise<PricingVendorOption[]> {
  const client = db();
  if (!client) {
    const extras = memoryDb().vendors;
    try {
      const poVendors = await listAllVendors();
      const merged = [...poVendors.map(vendorOptionFromRecord)];
      for (const extra of extras) {
        if (!merged.some((row) => row.name.toLowerCase() === extra.name.toLowerCase())) merged.push(extra);
      }
      return merged.sort((a, b) => a.name.localeCompare(b.name));
    } catch {
      return extras;
    }
  }

  const vendors = await listAllVendors();
  const options = vendors.map(vendorOptionFromRecord);
  const profiles = await listVendorProfiles().catch(() => []);
  for (const profile of profiles) {
    if (!options.some((row) => row.name.toLowerCase() === profile.vendor_name.toLowerCase())) {
      options.push({
        id: profile.id,
        name: profile.vendor_name,
        contactName: profile.contact_name,
        email: profile.allowed_emails[0] ?? null,
        source: "pricing_profile",
      });
    }
  }
  return options.sort((a, b) => a.name.localeCompare(b.name));
}

export async function ensureVendorByName(name: string, contactName?: string | null): Promise<PricingVendorOption> {
  const trimmed = name.trim() || "Wire vendor";
  const listed = await listPricingVendors();
  const existing = listed.find((row) => row.name.toLowerCase() === trimmed.toLowerCase());
  if (existing) return resolveCanonicalVendor(existing.id);

  const client = db();
  if (!client) {
    const created: PricingVendorOption = {
      id: randomUUID(),
      name: trimmed,
      contactName: contactName ?? null,
      email: null,
      source: "vendors",
    };
    memoryDb().vendors.push(created);
    return created;
  }
  const { data, error } = await client
    .from("vendors")
    .insert({
      name: trimmed,
      contact_name: contactName ?? null,
      notes: "Created while approving a vendor price sheet.",
    })
    .select("*")
    .single();
  if (error) throw error;
  return {
    id: String(data.id),
    name: String(data.name),
    contactName: (data.contact_name as string) ?? null,
    email: (data.email as string) ?? null,
    source: "vendors",
  };
}

export async function resolveCanonicalVendor(vendorId: string): Promise<PricingVendorOption> {
  const client = db();
  if (!client) {
    const listed = await listPricingVendors();
    const match = listed.find((row) => row.id === vendorId) || memoryDb().vendors.find((row) => row.id === vendorId);
    if (match) return match;
    throw new Error("Vendor not found.");
  }

  const existing = await getVendor(vendorId);
  if (existing) return vendorOptionFromRecord(existing);

  const profiles = await listVendorProfiles();
  const profile = profiles.find((row) => row.id === vendorId);
  if (profile) {
    const vendors = await listAllVendors();
    const byName = vendors.find((row) => row.name.toLowerCase() === profile.vendor_name.toLowerCase());
    if (byName) return vendorOptionFromRecord(byName);
    const { data, error } = await client
      .from("vendors")
      .insert({
        name: profile.vendor_name,
        email: profile.allowed_emails[0] ?? null,
        contact_name: profile.contact_name,
        notes: "Created from vendor pricing profile for price-sheet import.",
      })
      .select("*")
      .single();
    if (error) throw error;
    return {
      id: String(data.id),
      name: String(data.name),
      contactName: (data.contact_name as string) ?? null,
      email: (data.email as string) ?? null,
      source: "vendors",
    };
  }

  const listed = await listPricingVendors();
  const match = listed.find((row) => row.id === vendorId);
  if (match) {
    if (match.source === "vendors") return match;
  }
  throw new Error("Vendor not found.");
}

export async function getVendorPriceMapping(vendorId: string): Promise<VendorPriceMapping | null> {
  const vendor = await resolveCanonicalVendor(vendorId);
  const client = db();
  if (!client) {
    return memoryDb().mappings.find((row) => row.vendor_id === vendor.id && row.name === "default")?.mapping ?? null;
  }
  const { data, error } = await client
    .from("vendor_price_mappings")
    .select("*")
    .eq("vendor_id", vendor.id)
    .eq("name", "default")
    .maybeSingle();
  if (error) throw error;
  return data ? ((data.mapping as VendorPriceMapping) ?? null) : null;
}

export async function saveVendorPriceMapping(vendorId: string, mapping: VendorPriceMapping): Promise<VendorPriceMappingRecord> {
  const vendor = await resolveCanonicalVendor(vendorId);
  const now = new Date().toISOString();
  const client = db();
  if (!client) {
    const existing = memoryDb().mappings.find((row) => row.vendor_id === vendor.id && row.name === "default");
    if (existing) {
      existing.mapping = mapping;
      existing.updated_at = now;
      return existing;
    }
    const created: VendorPriceMappingRecord = {
      id: randomUUID(),
      vendor_id: vendor.id,
      name: "default",
      mapping,
      created_at: now,
      updated_at: now,
    };
    memoryDb().mappings.push(created);
    return created;
  }
  const { data, error } = await client
    .from("vendor_price_mappings")
    .upsert(
      {
        vendor_id: vendor.id,
        name: "default",
        mapping,
        updated_at: now,
      },
      { onConflict: "vendor_id,name" }
    )
    .select("*")
    .single();
  if (error) throw error;
  return {
    id: String(data.id),
    vendor_id: String(data.vendor_id),
    name: String(data.name),
    mapping: data.mapping as VendorPriceMapping,
    created_at: String(data.created_at),
    updated_at: String(data.updated_at),
  };
}

function rowToRecord(
  vendorId: string,
  batchId: string,
  row: NormalizedVendorPriceRow,
  input: {
    status: VendorSkuPriceStatus;
    effectiveDate: string | null;
    expiresAt: string | null;
    sourceFilename: string | null;
  }
): VendorSkuPriceRecord {
  const now = new Date().toISOString();
  return {
    id: randomUUID(),
    vendor_id: vendorId,
    import_batch_id: batchId,
    vendor_code: row.vendorCode,
    raw_description: row.rawDescription,
    catalog_sku: row.catalogSku,
    product_type: row.productType,
    finish: row.finish,
    gauge: row.gauge,
    length_ft: row.lengthFt,
    pieces_per_bundle: row.piecesPerBundle,
    weight_lb: row.weightLb,
    bundles_per_pallet: row.bundlesPerPallet,
    original_price: row.originalPrice,
    original_unit: row.originalUnit,
    quantity_tier: row.quantityTier,
    normalized_price_per_lb: row.normalizedPricePerLb,
    freight_terms: row.freightTerms,
    moq: row.moq,
    effective_date: input.effectiveDate,
    expires_at: input.expiresAt,
    source_filename: input.sourceFilename,
    status: input.status,
    warnings: row.warnings,
    suggested_fields: row.suggestedFields,
    created_at: now,
    updated_at: now,
  };
}

export async function saveVendorSkuPrices(input: {
  vendorId: string;
  rows: NormalizedVendorPriceRow[];
  mapping: VendorPriceMapping;
  sourceFilename?: string | null;
  sourceKind?: VendorPriceImportBatch["source_kind"];
  effectiveDate?: string | null;
  expiresAt?: string | null;
  notes?: string | null;
  status?: VendorSkuPriceStatus;
  saveMapping?: boolean;
}): Promise<{ batch: VendorPriceImportBatch; prices: VendorSkuPriceRecord[] }> {
  const vendor = await resolveCanonicalVendor(input.vendorId);
  const status = input.status ?? "active";
  const now = new Date().toISOString();
  const warningCount = input.rows.reduce((sum, row) => sum + row.warnings.length, 0);
  const client = db();

  if (input.saveMapping) {
    await saveVendorPriceMapping(vendor.id, input.mapping);
  }

  if (!client) {
    if (status === "active") {
      for (const price of memoryDb().prices) {
        if (price.vendor_id === vendor.id && price.status === "active") {
          price.status = "archived";
          price.updated_at = now;
        }
      }
      for (const batch of memoryDb().batches) {
        if (batch.vendor_id === vendor.id && batch.status === "active") {
          batch.status = "archived";
          batch.updated_at = now;
        }
      }
    }
    const batch: VendorPriceImportBatch = {
      id: randomUUID(),
      vendor_id: vendor.id,
      source_filename: input.sourceFilename ?? null,
      source_kind: input.sourceKind ?? "admin_upload",
      effective_date: input.effectiveDate ?? null,
      expires_at: input.expiresAt ?? null,
      notes: input.notes ?? null,
      mapping: input.mapping,
      row_count: input.rows.length,
      warning_count: warningCount,
      status,
      created_at: now,
      updated_at: now,
    };
    const prices = input.rows.map((row) =>
      rowToRecord(vendor.id, batch.id, row, {
        status,
        effectiveDate: input.effectiveDate ?? null,
        expiresAt: input.expiresAt ?? null,
        sourceFilename: input.sourceFilename ?? null,
      })
    );
    memoryDb().batches.unshift(batch);
    memoryDb().prices.unshift(...prices);
    return { batch, prices };
  }

  if (status === "active") {
    await client.from("vendor_sku_prices").update({ status: "archived", updated_at: now }).eq("vendor_id", vendor.id).eq("status", "active");
    await client
      .from("vendor_price_import_batches")
      .update({ status: "archived", updated_at: now })
      .eq("vendor_id", vendor.id)
      .eq("status", "active");
  }

  const { data: batchRow, error: batchError } = await client
    .from("vendor_price_import_batches")
    .insert({
      vendor_id: vendor.id,
      source_filename: input.sourceFilename ?? null,
      source_kind: input.sourceKind ?? "admin_upload",
      effective_date: input.effectiveDate ?? null,
      expires_at: input.expiresAt ?? null,
      notes: input.notes ?? null,
      mapping: input.mapping,
      row_count: input.rows.length,
      warning_count: warningCount,
      status,
    })
    .select("*")
    .single();
  if (batchError) throw batchError;

  const payload = input.rows.map((row) => {
    const record = rowToRecord(vendor.id, String(batchRow.id), row, {
      status,
      effectiveDate: input.effectiveDate ?? null,
      expiresAt: input.expiresAt ?? null,
      sourceFilename: input.sourceFilename ?? null,
    });
    const { id: _id, created_at: _c, updated_at: _u, ...rest } = record;
    return rest;
  });
  const { data: priceRows, error: priceError } = await client.from("vendor_sku_prices").insert(payload).select("*");
  if (priceError) throw priceError;
  return {
    batch: {
      id: String(batchRow.id),
      vendor_id: String(batchRow.vendor_id),
      source_filename: (batchRow.source_filename as string) ?? null,
      source_kind: batchRow.source_kind as VendorPriceImportBatch["source_kind"],
      effective_date: batchRow.effective_date ? String(batchRow.effective_date).slice(0, 10) : null,
      expires_at: batchRow.expires_at ? String(batchRow.expires_at).slice(0, 10) : null,
      notes: (batchRow.notes as string) ?? null,
      mapping: (batchRow.mapping as VendorPriceMapping) ?? { sheets: [] },
      row_count: Number(batchRow.row_count ?? 0),
      warning_count: Number(batchRow.warning_count ?? 0),
      status: batchRow.status as VendorSkuPriceStatus,
      created_at: String(batchRow.created_at),
      updated_at: String(batchRow.updated_at),
    },
    prices: (priceRows ?? []).map((row) => mapPrice(row as Record<string, unknown>)),
  };
}

export async function listVendorSkuPrices(filter?: {
  vendorId?: string;
  status?: VendorSkuPriceStatus | VendorSkuPriceStatus[];
}): Promise<VendorSkuPriceRecord[]> {
  const statuses = filter?.status ? (Array.isArray(filter.status) ? filter.status : [filter.status]) : null;
  const client = db();
  if (!client) {
    return memoryDb().prices.filter((row) => {
      if (filter?.vendorId && row.vendor_id !== filter.vendorId) return false;
      if (statuses && !statuses.includes(row.status)) return false;
      return true;
    });
  }
  let query = client.from("vendor_sku_prices").select("*").order("created_at", { ascending: false });
  if (filter?.vendorId) {
    const vendor = await resolveCanonicalVendor(filter.vendorId);
    query = query.eq("vendor_id", vendor.id);
  }
  if (statuses) query = query.in("status", statuses);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => mapPrice(row as Record<string, unknown>));
}

export async function listVendorPriceBatches(vendorId?: string): Promise<VendorPriceImportBatch[]> {
  const client = db();
  if (!client) {
    return memoryDb().batches.filter((row) => (vendorId ? row.vendor_id === vendorId : true));
  }
  let query = client.from("vendor_price_import_batches").select("*").order("created_at", { ascending: false });
  if (vendorId) {
    const vendor = await resolveCanonicalVendor(vendorId);
    query = query.eq("vendor_id", vendor.id);
  }
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({
    id: String(row.id),
    vendor_id: String(row.vendor_id),
    source_filename: (row.source_filename as string) ?? null,
    source_kind: row.source_kind as VendorPriceImportBatch["source_kind"],
    effective_date: row.effective_date ? String(row.effective_date).slice(0, 10) : null,
    expires_at: row.expires_at ? String(row.expires_at).slice(0, 10) : null,
    notes: (row.notes as string) ?? null,
    mapping: (row.mapping as VendorPriceMapping) ?? { sheets: [] },
    row_count: Number(row.row_count ?? 0),
    warning_count: Number(row.warning_count ?? 0),
    status: row.status as VendorSkuPriceStatus,
    created_at: String(row.created_at),
    updated_at: String(row.updated_at),
  }));
}
