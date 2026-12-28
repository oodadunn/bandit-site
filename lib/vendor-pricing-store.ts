/**
 * Private persistence for vendor pricing.
 * Uses Supabase service role when configured; otherwise an in-process memory store
 * so local/dev and builds keep working with no database.
 */
import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { todayInChicago } from "@/lib/chicago-date";

export type VendorProfile = {
  id: string;
  vendor_name: string;
  contact_name: string | null;
  allowed_emails: string[];
  active: boolean;
  notes: string | null;
};

export type SubmissionSource = "email" | "magic_link" | "admin";
export type SubmissionStatus = "pending_approval" | "approved" | "scheduled" | "published" | "rejected";

export type VendorPriceSubmission = {
  id: string;
  vendor_id: string | null;
  source: SubmissionSource;
  sender_email: string | null;
  effective_date: string | null;
  raw_subject: string | null;
  raw_text: string | null;
  parsed_full_pallet_per_lb: number | null;
  parsed_under_pallet_per_lb: number | null;
  parsed_stump_per_spool: number | null;
  parsed_box_per_100lb: number | null;
  parsed_sku_overrides: Record<string, unknown>;
  parsed_line_items: unknown[];
  validation_flags: unknown;
  status: SubmissionStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  notes: string | null;
  created_at: string;
  magic_link_id?: string | null;
  packaging_specs?: unknown;
  warehouse_zips?: string[];
  uploaded_file_url?: string | null;
  canonical_vendor_id?: string | null;
  lead_time_days?: number | null;
  confirm_on_file?: boolean;
  adjustment_note?: string | null;
};

export type PublishedRetailRow = {
  id: string;
  effective_date: string;
  default_margin: number;
  full_pallet_retail_per_lb: number;
  under_pallet_retail_per_lb: number;
  stump_retail_per_spool: number | null;
  box_retail_per_100lb: number | null;
  sku_retail_overrides: Record<string, unknown>;
  source_submission_id: string | null;
  published_at: string;
};

type MemoryDb = {
  profiles: VendorProfile[];
  submissions: VendorPriceSubmission[];
  published: PublishedRetailRow[];
};

const globalStore = globalThis as typeof globalThis & { __banditVendorPricing?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditVendorPricing) {
    globalStore.__banditVendorPricing = { profiles: [], submissions: [], published: [] };
  }
  return globalStore.__banditVendorPricing;
}

export function resetVendorPricingStoreForTests(): void {
  globalStore.__banditVendorPricing = { profiles: [], submissions: [], published: [] };
}

export function isVendorPricingDbConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isVendorPricingDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function envAllowedEmails(): string[] {
  return (process.env.ALLOWED_VENDOR_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function mapSubmission(row: Record<string, unknown>): VendorPriceSubmission {
  return {
    id: String(row.id),
    vendor_id: row.vendor_id ? String(row.vendor_id) : null,
    source: row.source as SubmissionSource,
    sender_email: (row.sender_email as string) ?? null,
    effective_date: row.effective_date ? String(row.effective_date).slice(0, 10) : null,
    raw_subject: (row.raw_subject as string) ?? null,
    raw_text: (row.raw_text as string) ?? null,
    parsed_full_pallet_per_lb: asNumber(row.parsed_full_pallet_per_lb),
    parsed_under_pallet_per_lb: asNumber(row.parsed_under_pallet_per_lb),
    parsed_stump_per_spool: asNumber(row.parsed_stump_per_spool),
    parsed_box_per_100lb: asNumber(row.parsed_box_per_100lb),
    parsed_sku_overrides: (row.parsed_sku_overrides as Record<string, unknown>) ?? {},
    parsed_line_items: Array.isArray(row.parsed_line_items) ? row.parsed_line_items : [],
    validation_flags: row.validation_flags ?? [],
    status: row.status as SubmissionStatus,
    reviewed_by: (row.reviewed_by as string) ?? null,
    reviewed_at: (row.reviewed_at as string) ?? null,
    notes: (row.notes as string) ?? null,
    created_at: String(row.created_at ?? new Date().toISOString()),
    magic_link_id: row.magic_link_id ? String(row.magic_link_id) : null,
    packaging_specs: row.packaging_specs ?? [],
    warehouse_zips: Array.isArray(row.warehouse_zips) ? row.warehouse_zips.map(String) : [],
    uploaded_file_url: (row.uploaded_file_url as string) ?? null,
    canonical_vendor_id: row.canonical_vendor_id ? String(row.canonical_vendor_id) : null,
    lead_time_days: asNumber(row.lead_time_days),
    confirm_on_file: Boolean(row.confirm_on_file),
    adjustment_note: (row.adjustment_note as string) ?? null,
  };
}

export async function listVendorProfiles(): Promise<VendorProfile[]> {
  const client = db();
  if (!client) {
    await ensureEnvVendorProfile();
    return memoryDb().profiles.filter((p) => p.active);
  }
  const { data, error } = await client.from("vendor_pricing_profiles").select("*").eq("active", true);
  if (error) throw error;
  return (data ?? []) as VendorProfile[];
}

export async function getVendorProfile(id: string): Promise<VendorProfile | null> {
  const client = db();
  if (!client) {
    await ensureEnvVendorProfile();
    return memoryDb().profiles.find((p) => p.id === id) ?? null;
  }
  const { data, error } = await client.from("vendor_pricing_profiles").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as VendorProfile) ?? null;
}

export async function findVendorByEmail(email: string): Promise<VendorProfile | null> {
  const needle = normalizeEmail(email);
  const profiles = await listVendorProfiles();
  const match = profiles.find((p) => p.allowed_emails.map(normalizeEmail).includes(needle));
  if (match) return match;
  if (envAllowedEmails().includes(needle)) {
    return ensureEnvVendorProfile();
  }
  return null;
}

export async function ensureEnvVendorProfile(): Promise<VendorProfile> {
  const emails = envAllowedEmails();
  const client = db();
  if (!client) {
    const existing = memoryDb().profiles[0];
    if (existing) {
      existing.allowed_emails = Array.from(new Set([...existing.allowed_emails, ...emails]));
      return existing;
    }
    const created: VendorProfile = {
      id: randomUUID(),
      vendor_name: "Wire vendor",
      contact_name: "Vendor contact",
      allowed_emails: emails,
      active: true,
      notes: "Created from ALLOWED_VENDOR_EMAILS fallback.",
    };
    memoryDb().profiles.push(created);
    return created;
  }

  const { data } = await client.from("vendor_pricing_profiles").select("*").eq("active", true).limit(1);
  if (data?.[0]) {
    const profile = data[0] as VendorProfile;
    if (emails.length) {
      const merged = Array.from(new Set([...(profile.allowed_emails || []).map(normalizeEmail), ...emails]));
      await client.from("vendor_pricing_profiles").update({ allowed_emails: merged, updated_at: new Date().toISOString() }).eq("id", profile.id);
      profile.allowed_emails = merged;
    }
    return profile;
  }

  const insert = {
    vendor_name: "Wire vendor",
    contact_name: "Vendor contact",
    allowed_emails: emails,
    active: true,
    notes: "Created from ALLOWED_VENDOR_EMAILS fallback.",
  };
  const { data: created, error } = await client.from("vendor_pricing_profiles").insert(insert).select("*").single();
  if (error) throw error;
  return created as VendorProfile;
}

export async function upsertVendorProfile(input: {
  id?: string;
  vendor_name: string;
  contact_name?: string | null;
  allowed_emails: string[];
  notes?: string | null;
}): Promise<VendorProfile> {
  const emails = input.allowed_emails.map(normalizeEmail);
  const client = db();
  if (!client) {
    if (input.id) {
      const existing = memoryDb().profiles.find((p) => p.id === input.id);
      if (existing) {
        existing.vendor_name = input.vendor_name;
        existing.contact_name = input.contact_name ?? existing.contact_name;
        existing.allowed_emails = emails;
        existing.notes = input.notes ?? existing.notes;
        return existing;
      }
    }
    const created: VendorProfile = {
      id: input.id || randomUUID(),
      vendor_name: input.vendor_name,
      contact_name: input.contact_name ?? null,
      allowed_emails: emails,
      active: true,
      notes: input.notes ?? null,
    };
    memoryDb().profiles.push(created);
    return created;
  }

  if (input.id) {
    const { data, error } = await client
      .from("vendor_pricing_profiles")
      .update({
        vendor_name: input.vendor_name,
        contact_name: input.contact_name ?? null,
        allowed_emails: emails,
        notes: input.notes ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.id)
      .select("*")
      .single();
    if (error) throw error;
    return data as VendorProfile;
  }

  const { data, error } = await client
    .from("vendor_pricing_profiles")
    .insert({
      vendor_name: input.vendor_name,
      contact_name: input.contact_name ?? null,
      allowed_emails: emails,
      notes: input.notes ?? null,
      active: true,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as VendorProfile;
}

export async function insertSubmission(
  row: Omit<VendorPriceSubmission, "id" | "created_at" | "reviewed_by" | "reviewed_at"> & {
    reviewed_by?: string | null;
    reviewed_at?: string | null;
  }
): Promise<VendorPriceSubmission> {
  const client = db();
  if (!client) {
    const created: VendorPriceSubmission = {
      ...row,
      id: randomUUID(),
      reviewed_by: row.reviewed_by ?? null,
      reviewed_at: row.reviewed_at ?? null,
      created_at: new Date().toISOString(),
    };
    memoryDb().submissions.unshift(created);
    return created;
  }
  const { data, error } = await client.from("vendor_price_submissions").insert(row).select("*").single();
  if (error) throw error;
  return mapSubmission(data as Record<string, unknown>);
}

export async function getSubmission(id: string): Promise<VendorPriceSubmission | null> {
  const client = db();
  if (!client) return memoryDb().submissions.find((s) => s.id === id) ?? null;
  const { data, error } = await client.from("vendor_price_submissions").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? mapSubmission(data as Record<string, unknown>) : null;
}

export async function listSubmissions(status?: SubmissionStatus | SubmissionStatus[]): Promise<VendorPriceSubmission[]> {
  const client = db();
  const statuses = status ? (Array.isArray(status) ? status : [status]) : null;
  if (!client) {
    return memoryDb().submissions.filter((s) => (statuses ? statuses.includes(s.status) : true));
  }
  let query = client.from("vendor_price_submissions").select("*").order("created_at", { ascending: false });
  if (statuses) query = query.in("status", statuses);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => mapSubmission(row as Record<string, unknown>));
}

export async function updateSubmission(
  id: string,
  patch: Partial<VendorPriceSubmission>
): Promise<VendorPriceSubmission> {
  const client = db();
  if (!client) {
    const existing = memoryDb().submissions.find((s) => s.id === id);
    if (!existing) throw new Error("Submission not found.");
    Object.assign(existing, patch);
    return existing;
  }
  const { data, error } = await client.from("vendor_price_submissions").update(patch).eq("id", id).select("*").single();
  if (error) throw error;
  return mapSubmission(data as Record<string, unknown>);
}

export async function insertPublishedRetail(
  row: Omit<PublishedRetailRow, "id" | "published_at">
): Promise<PublishedRetailRow> {
  const client = db();
  if (!client) {
    const created: PublishedRetailRow = {
      ...row,
      id: randomUUID(),
      published_at: new Date().toISOString(),
    };
    memoryDb().published.unshift(created);
    return created;
  }
  const { data, error } = await client.from("published_retail_pricing").insert(row).select("*").single();
  if (error) throw error;
  return data as PublishedRetailRow;
}

export async function listPublishedRetail(): Promise<PublishedRetailRow[]> {
  const client = db();
  if (!client) {
    return [...memoryDb().published].sort((a, b) =>
      a.effective_date === b.effective_date ? b.published_at.localeCompare(a.published_at) : b.effective_date.localeCompare(a.effective_date)
    );
  }
  const { data, error } = await client
    .from("published_retail_pricing")
    .select("*")
    .order("effective_date", { ascending: false })
    .order("published_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as PublishedRetailRow[];
}

export async function getActivePublishedRetail(today = todayInChicago()): Promise<PublishedRetailRow | null> {
  const client = db();
  if (!client) {
    return (
      memoryDb()
        .published.filter((row) => row.effective_date <= today)
        .sort((a, b) => (a.effective_date === b.effective_date ? b.published_at.localeCompare(a.published_at) : b.effective_date.localeCompare(a.effective_date)))[0] ??
      null
    );
  }
  const { data, error } = await client
    .from("published_retail_pricing")
    .select("*")
    .lte("effective_date", today)
    .order("effective_date", { ascending: false })
    .order("published_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return (data as PublishedRetailRow) ?? null;
}

export async function latestApprovedVendorCosts(): Promise<VendorPriceSubmission | null> {
  const rows = await listSubmissions(["approved", "scheduled", "published"]);
  return rows[0] ?? null;
}

export async function latestApprovedVendorCostsForVendor(vendor: {
  id: string;
  name: string;
  email?: string | null;
}): Promise<VendorPriceSubmission | null> {
  const profiles = await listVendorProfiles();
  const email = vendor.email?.trim().toLowerCase() ?? "";
  const profile =
    profiles.find((row) => row.id === vendor.id) ||
    profiles.find((row) => row.vendor_name.trim().toLowerCase() === vendor.name.trim().toLowerCase()) ||
    (email
      ? profiles.find((row) => row.allowed_emails.map((value) => value.trim().toLowerCase()).includes(email))
      : undefined);
  if (!profile) return null;
  const rows = await listSubmissions(["approved", "scheduled", "published"]);
  return rows.find((row) => row.vendor_id === profile.id) ?? null;
}
