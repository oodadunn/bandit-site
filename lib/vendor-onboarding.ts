/**
 * Self-serve vendor setup packets and the PO approval gate.
 * Bank routing and account numbers never land in this store.
 * Mercury Bill Pay is the system of record for ACH details.
 */
import { randomBytes, randomUUID } from "crypto";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  approvedVendorDefaults,
  getVendor,
  isPurchaseOrderDbConfigured,
  listAllVendors,
  mapVendor,
  memoryPurchaseOrderVendors,
  purchaseOrderDb,
  type VendorOnboardingStatus,
  type VendorRecord,
} from "@/lib/purchase-orders";
import {
  VENDOR_DEFAULT_PAYMENT_TERMS,
  VENDOR_LEGACY_ACH_REMITTANCE,
  VENDOR_OTHER_PAYMENT_TERMS,
  VENDOR_PRODUCT_LINES,
  VENDOR_REMITTANCE_METHODS,
  normalizeRemittanceMethod,
} from "@/lib/vendor-onboarding-shared";
import { appendSmsOptInToNotes, parseSmsOptIn } from "@/lib/sms-compliance";

export const VENDOR_DOCUMENTS_BUCKET = "vendor-documents";
export {
  VENDOR_APPLY_PATH,
  VENDOR_APPLY_URL,
  VENDOR_DEFAULT_PAYMENT_TERMS,
  VENDOR_OTHER_PAYMENT_TERMS,
  VENDOR_PAYMENT_TERMS,
  VENDOR_PRODUCT_LINES,
  VENDOR_REMITTANCE_METHODS,
  W9_MAX_BYTES,
  isExceptionVendorPaymentTerms,
  vendorApplyUrl,
  vendorRemittanceMethodLabel,
} from "@/lib/vendor-onboarding-shared";

export type VendorApplyInput = {
  token?: string | null;
  legal_name: string;
  dba_name?: string | null;
  contact_name: string;
  email: string;
  phone: string;
  remit_email: string;
  payment_terms: string;
  remittance_method: string;
  warehouse_zips: string[];
  lead_time_days: number;
  product_lines: string[];
  sms_opt_in?: unknown;
};

export type VendorApprovalGate = {
  approved: boolean;
  w9OnFile: boolean;
  mercuryReady: boolean;
  missing: string[];
  message: string | null;
};

const memoryW9 = globalThis as typeof globalThis & { __banditVendorW9?: Map<string, Buffer> };

function w9Memory(): Map<string, Buffer> {
  if (!memoryW9.__banditVendorW9) memoryW9.__banditVendorW9 = new Map();
  return memoryW9.__banditVendorW9;
}

export function resetVendorOnboardingStoreForTests(): void {
  memoryW9.__banditVendorW9 = new Map();
}

export function vendorApprovalGate(vendor: VendorRecord | null | undefined): VendorApprovalGate {
  if (!vendor) {
    return {
      approved: false,
      w9OnFile: false,
      mercuryReady: false,
      missing: ["Vendor record"],
      message: "This purchase order is not linked to a vendor record. Open Vendors to finish onboarding.",
    };
  }
  const w9OnFile = Boolean(vendor.w9_received_at);
  const mercuryReady = Boolean(vendor.mercury_remittance_verified_at);
  const missing: string[] = [];
  if (!w9OnFile) missing.push("Missing W-9");
  if (!mercuryReady) missing.push("Missing Mercury remittance");
  if (vendor.onboarding_status === "rejected") missing.push("Vendor rejected");
  if (vendor.onboarding_status !== "approved") missing.push("Vendor not approved");
  const approved = vendor.onboarding_status === "approved" && w9OnFile && mercuryReady;
  return {
    approved,
    w9OnFile,
    mercuryReady,
    missing: approved ? [] : Array.from(new Set(missing)),
    message: approved
      ? null
      : `Vendor PO cannot be emailed until ${vendor.name} is approved. ${missing.join(". ")}.`,
  };
}

export async function vendorApprovalGateForPurchaseOrder(input: {
  vendor_id?: string | null;
}): Promise<VendorApprovalGate> {
  const vendor = input.vendor_id ? await getVendor(input.vendor_id) : null;
  if (vendor) return vendorApprovalGate(vendor);
  const vendors = await listAllVendors();
  return vendorApprovalGate(vendors.find((row) => row.active) ?? vendors[0] ?? null);
}

function cleanText(value: unknown, max = 200): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanEmail(value: unknown): string {
  return cleanText(value, 180).toLowerCase();
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function parseWarehouseZips(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(",") : String(value ?? "");
  return Array.from(
    new Set(
      raw
        .split(/[,\s]+/)
        .map((zip) => zip.trim())
        .filter((zip) => /^\d{5}(?:-\d{4})?$/.test(zip))
    )
  );
}

function isAcceptedRemittanceMethod(value: string): boolean {
  return (
    (VENDOR_REMITTANCE_METHODS as readonly string[]).includes(value) || value === VENDOR_LEGACY_ACH_REMITTANCE
  );
}

export function parseProductLines(value: unknown): string[] {
  const list = Array.isArray(value) ? value : String(value ?? "").split(",");
  return Array.from(
    new Set(
      list
        .map((item) => cleanText(item, 80))
        .filter((item) => (VENDOR_PRODUCT_LINES as readonly string[]).includes(item))
    )
  );
}

export function validateVendorApplyInput(input: VendorApplyInput): string | null {
  if (!cleanText(input.legal_name, 180)) return "Company legal name is required.";
  if (!cleanText(input.contact_name, 120)) return "Primary contact name is required.";
  if (!isEmail(cleanEmail(input.email))) return "A valid primary contact email is required.";
  if (!cleanText(input.phone, 40)) return "Primary contact phone is required.";
  if (!isEmail(cleanEmail(input.remit_email))) return "A valid accounts receivable / remittance email is required.";
  const paymentTerms = cleanText(input.payment_terms, 80);
  if (!paymentTerms) return "Payment terms are required.";
  if (paymentTerms === VENDOR_OTHER_PAYMENT_TERMS) {
    return "Enter the requested payment terms. Non-standard terms require approval before onboarding is finalized.";
  }
  const remittanceMethod = String(input.remittance_method ?? "").trim();
  if (!isAcceptedRemittanceMethod(remittanceMethod)) {
    return "Choose ACH (Direct Deposit) or Check as the remittance method.";
  }
  if (!parseWarehouseZips(input.warehouse_zips).length) return "Add at least one ship-from warehouse ZIP code.";
  if (!Number.isFinite(input.lead_time_days) || input.lead_time_days < 0 || input.lead_time_days > 90) {
    return "Lead time must be a number of business days between 0 and 90.";
  }
  if (!parseProductLines(input.product_lines).length) return "Select at least one product or service.";
  return null;
}

async function findVendorByToken(token: string): Promise<VendorRecord | null> {
  const trimmed = token.trim();
  if (!trimmed) return null;
  const client = purchaseOrderDb();
  if (!client) {
    return memoryPurchaseOrderVendors().find((vendor) => vendor.onboarding_token === trimmed) ?? null;
  }
  const { data, error } = await client.from("vendors").select("*").eq("onboarding_token", trimmed).maybeSingle();
  if (error) throw error;
  return data ? mapVendor(data as Record<string, unknown>) : null;
}

export async function loadVendorInvite(token: string | null | undefined): Promise<VendorRecord | null> {
  if (!token?.trim()) return null;
  return findVendorByToken(token);
}

export async function saveVendorAuthUserId(vendor: VendorRecord, authUserId: string): Promise<VendorRecord> {
  return persistVendor({ ...vendor, auth_user_id: authUserId }, vendor.id);
}

async function persistVendor(record: VendorRecord, existingId?: string | null): Promise<VendorRecord> {
  const client = purchaseOrderDb();
  const payload = {
    name: record.name,
    email: record.email,
    contact_name: record.contact_name,
    payment_terms: record.payment_terms,
    active: record.active,
    notes: record.notes,
    dba_name: record.dba_name,
    phone: record.phone,
    remit_email: record.remit_email,
    remittance_method: record.remittance_method,
    remit_mailing_address: record.remit_mailing_address,
    lead_time_days: record.lead_time_days,
    warehouse_zips: record.warehouse_zips,
    product_lines: record.product_lines,
    onboarding_status: record.onboarding_status,
    w9_received_at: record.w9_received_at,
    w9_storage_path: record.w9_storage_path,
    mercury_remittance_verified_at: record.mercury_remittance_verified_at,
    onboarding_submitted_at: record.onboarding_submitted_at,
    approved_at: record.approved_at,
    onboarding_token: record.onboarding_token,
    onboarding_reminder_sent_at: record.onboarding_reminder_sent_at,
    auth_user_id: record.auth_user_id,
    updated_at: new Date().toISOString(),
  };
  if (!client) {
    const store = memoryPurchaseOrderVendors();
    const index = store.findIndex((vendor) => vendor.id === (existingId || record.id));
    if (index >= 0) store[index] = record;
    else store.push(record);
    return record;
  }
  if (existingId) {
    const { data, error } = await client.from("vendors").update(payload).eq("id", existingId).select("*").single();
    if (error) throw error;
    return mapVendor(data as Record<string, unknown>);
  }
  const { data, error } = await client
    .from("vendors")
    .insert({ id: record.id, ...payload, created_at: new Date().toISOString() })
    .select("*")
    .single();
  if (error) throw error;
  return mapVendor(data as Record<string, unknown>);
}

export async function downloadVendorW9(vendor: VendorRecord): Promise<{ bytes: Buffer; filename: string } | null> {
  if (!vendor.w9_storage_path) return null;
  if (!isPurchaseOrderDbConfigured()) {
    const bytes = w9Memory().get(vendor.w9_storage_path);
    return bytes ? { bytes, filename: `${vendor.name.replace(/\s+/g, "-")}-W9.pdf` } : null;
  }
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.storage.from(VENDOR_DOCUMENTS_BUCKET).download(vendor.w9_storage_path);
  if (error || !data) return null;
  return {
    bytes: Buffer.from(await data.arrayBuffer()),
    filename: `${vendor.name.replace(/\s+/g, "-")}-W9.pdf`,
  };
}

export async function signedVendorW9Url(vendor: VendorRecord, expiresIn = 60 * 10): Promise<string | null> {
  if (!vendor.w9_storage_path || !isPurchaseOrderDbConfigured()) return null;
  const sb = getSupabaseAdmin();
  const { data, error } = await sb.storage
    .from(VENDOR_DOCUMENTS_BUCKET)
    .createSignedUrl(vendor.w9_storage_path, expiresIn);
  if (error) return null;
  return data?.signedUrl ?? null;
}

export async function submitVendorSetupPacket(input: VendorApplyInput): Promise<VendorRecord> {
  const error = validateVendorApplyInput(input);
  if (error) throw new Error(error);

  const invite = input.token ? await findVendorByToken(input.token) : null;
  const now = new Date().toISOString();
  const id = invite?.id ?? randomUUID();

  const record = approvedVendorDefaults({
    id,
    name: cleanText(input.legal_name, 180),
    dba_name: cleanText(input.dba_name, 180) || null,
    email: cleanEmail(input.email),
    contact_name: cleanText(input.contact_name, 120),
    phone: cleanText(input.phone, 40),
    remit_email: cleanEmail(input.remit_email),
    payment_terms: cleanText(input.payment_terms, 80),
    remittance_method: normalizeRemittanceMethod(input.remittance_method),
    remit_mailing_address: invite?.remit_mailing_address ?? null,
    warehouse_zips: parseWarehouseZips(input.warehouse_zips),
    lead_time_days: Math.round(input.lead_time_days),
    product_lines: parseProductLines(input.product_lines),
    active: true,
    notes: appendSmsOptInToNotes(
      invite?.notes ?? "W-9 and remittance details pending Mercury Invite Recipient.",
      parseSmsOptIn(input.sms_opt_in)
    ),
    onboarding_status: "pending",
    w9_received_at: invite?.w9_received_at ?? null,
    w9_storage_path: invite?.w9_storage_path ?? null,
    mercury_remittance_verified_at: invite?.mercury_remittance_verified_at ?? null,
    onboarding_submitted_at: now,
    approved_at: null,
    onboarding_token: invite?.onboarding_token ?? input.token ?? randomBytes(18).toString("hex"),
    onboarding_reminder_sent_at: invite?.onboarding_reminder_sent_at ?? null,
    auth_user_id: invite?.auth_user_id ?? null,
  });

  const saved = await persistVendor(record, invite?.id ?? null);
  try {
    const { ensureVendorPortalAccount } = await import("@/lib/vendor-portal-auth");
    return await ensureVendorPortalAccount(saved);
  } catch (error) {
    console.error("vendor portal account create failed", error);
    return saved;
  }
}

export async function createVendorInvite(input: {
  email: string;
  name?: string | null;
  contact_name?: string | null;
}): Promise<VendorRecord> {
  const email = cleanEmail(input.email);
  if (!isEmail(email)) throw new Error("A valid vendor email is required.");
  const token = randomBytes(18).toString("hex");
  const record = approvedVendorDefaults({
    id: randomUUID(),
    name: cleanText(input.name, 180) || email,
    email,
    contact_name: cleanText(input.contact_name, 120) || null,
    payment_terms: VENDOR_DEFAULT_PAYMENT_TERMS,
    remittance_method: "ACH",
    active: true,
    onboarding_status: "pending",
    onboarding_token: token,
    w9_received_at: null,
    mercury_remittance_verified_at: null,
    approved_at: null,
  });
  return persistVendor(record);
}

export async function updateVendorOnboarding(
  id: string,
  patch: {
    w9_on_file?: boolean;
    mercury_ready?: boolean;
    onboarding_status?: VendorOnboardingStatus;
    name?: string;
    email?: string | null;
    contact_name?: string | null;
    payment_terms?: string;
    remit_email?: string | null;
    remittance_method?: string;
    remit_mailing_address?: string | null;
    notes?: string | null;
    active?: boolean;
  }
): Promise<VendorRecord> {
  const existing = await getVendor(id);
  if (!existing) throw new Error("Vendor not found.");
  const now = new Date().toISOString();
  const next: VendorRecord = {
    ...existing,
    name: patch.name?.trim() || existing.name,
    email: patch.email === undefined ? existing.email : patch.email,
    contact_name: patch.contact_name === undefined ? existing.contact_name : patch.contact_name,
    payment_terms: patch.payment_terms?.trim() || existing.payment_terms,
    remit_email: patch.remit_email === undefined ? existing.remit_email : patch.remit_email,
    remittance_method: patch.remittance_method?.trim()
      ? normalizeRemittanceMethod(patch.remittance_method)
      : existing.remittance_method,
    remit_mailing_address:
      patch.remit_mailing_address === undefined ? existing.remit_mailing_address : patch.remit_mailing_address,
    notes: patch.notes === undefined ? existing.notes : patch.notes,
    active: patch.active ?? existing.active,
    w9_received_at:
      patch.w9_on_file === undefined ? existing.w9_received_at : patch.w9_on_file ? existing.w9_received_at || now : null,
    mercury_remittance_verified_at:
      patch.mercury_ready === undefined
        ? existing.mercury_remittance_verified_at
        : patch.mercury_ready
          ? existing.mercury_remittance_verified_at || now
          : null,
  };

  if (patch.onboarding_status === "approved") {
    if (!next.w9_received_at || !next.mercury_remittance_verified_at) {
      throw new Error("Approve Vendor stays locked until W-9 on file and Mercury remittance ready are both checked.");
    }
    next.onboarding_status = "approved";
    next.approved_at = now;
    next.active = true;
  } else if (patch.onboarding_status === "rejected") {
    next.onboarding_status = "rejected";
    next.approved_at = null;
  } else if (patch.onboarding_status === "pending") {
    next.onboarding_status = "pending";
    next.approved_at = null;
  } else if (next.onboarding_status === "approved" && (!next.w9_received_at || !next.mercury_remittance_verified_at)) {
    next.onboarding_status = "pending";
    next.approved_at = null;
  }

  return persistVendor(next, existing.id);
}

export async function listPendingVendors(): Promise<VendorRecord[]> {
  const vendors = await listAllVendors();
  return vendors.filter((vendor) => vendor.onboarding_status === "pending" && vendor.onboarding_submitted_at);
}

export async function markVendorReminderSent(id: string): Promise<void> {
  const existing = await getVendor(id);
  if (!existing) return;
  await persistVendor({ ...existing, onboarding_reminder_sent_at: new Date().toISOString() }, existing.id);
}
