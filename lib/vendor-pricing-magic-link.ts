/**
 * Tokenized vendor pricing + LTL pallet-spec magic links.
 * Public pages authenticate only by the unguessable token.
 * Never leak another vendor's costs, identity, or warehouse data.
 */
import { randomBytes, randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { BRAND } from "@/lib/brand";
import { sendEmail, wrapEmailHtml, type EmailPayload, type EmailResult } from "@/lib/email";
import {
  DEFAULT_WIRE_PACKAGING_SPECS,
  PACKAGING_FAMILIES,
  loadWirePackagingSpecs,
  type PackagingFamily,
  type WirePackagingSpec,
} from "@/lib/freight/packaging-specs";
import { getVendor, listAllVendors, type VendorRecord } from "@/lib/purchase-orders";
import { getSiteBaseUrl } from "@/lib/stripe";
import { parseGenericPriceSheet, type NormalizedVendorPriceRow } from "@/lib/vendor-price-sheet";
import { parseVendorSubmission } from "@/lib/vendor-pricing-parser";
import { decideSubmission, encodeSubmissionNotes } from "@/lib/vendor-pricing";
import {
  getSubmission,
  insertSubmission,
  listSubmissions,
  listVendorProfiles,
  updateSubmission,
  upsertVendorProfile,
  type VendorPriceSubmission,
} from "@/lib/vendor-pricing-store";
import { listVendorSkuPrices } from "@/lib/vendor-sku-prices-store";
import { parseWarehouseZips } from "@/lib/vendor-onboarding-shared";
import { updateVendorLogistics } from "@/lib/vendor-onboarding";
import { getWireSku } from "@/lib/wire-catalog";

export const VENDOR_PRICING_MAGIC_PATH = "/vendors/pricing";
export const VENDOR_PRICING_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const VENDOR_PRICING_FILE_MAX_BYTES = 10 * 1024 * 1024;
export const BANDIT_QUOTES_EMAIL = "quotes@banditwire.com";
export const BANDIT_JASON_EMAIL = "jason@banditwire.com";

export const PACKAGING_FAMILY_LABELS: Record<PackagingFamily, string> = {
  single_loop_coiled_pallet: "Single-loop coiled pallet",
  single_loop_partial: "Single-loop partial pallet",
  single_loop_straight: "Single-loop straight bundles",
  double_loop_coiled_pallet: "Double-loop coiled pallet",
  box_wire_pallet: "100 lb box wire pallet",
  box_wire_50_pallet: "50 lb box wire pallet",
  stump_wire_pallet: "Stump / stand wire pallet",
};

export type MagicLinkStatus = "none" | "active" | "opened" | "submitted_pending" | "submitted" | "expired" | "revoked";

export type VendorPricingMagicLink = {
  id: string;
  token: string;
  vendor_id: string;
  priority_note: string | null;
  expires_at: string | null;
  revoked_at: string | null;
  last_opened_at: string | null;
  submitted_at: string | null;
  created_at: string;
};

export type PortalPriceLine = {
  id: string;
  family: "box_wire" | "stand_wire" | "double_loop" | "on_file" | "extra" | "uploaded";
  sku: string | null;
  description: string;
  gauge: string | null;
  finish: string | null;
  unit: string | null;
  price: string | null;
  carton_price: string | null;
  skid_price: string | null;
  cartons_per_skid: string | null;
  stem_1800_price: string | null;
  stem_2000_price: string | null;
  notes: string | null;
};

export type PortalPackagingSpec = {
  family: PackagingFamily;
  label: string;
  units_per_pallet: string;
  pallet_length_in: string;
  pallet_width_in: string;
  pallet_height_in: string;
  pallet_tare_lb: string;
  freight_class: string;
  nmfc_item_code: string;
  nmfc_sub_code: string;
  is_stackable: "" | "yes" | "no";
};

export type VendorPricingPublicView = {
  vendor_name: string;
  contact_name: string | null;
  priority_note: string | null;
  warehouse_zips: string[];
  lead_time_days: number | null;
  effective_date: string | null;
  pricing_notes: string | null;
  on_file_status: "approved" | "benchmark" | "none";
  on_file_label: string;
  on_file_lines: PortalPriceLine[];
  missing_lines: PortalPriceLine[];
  packaging_specs: PortalPackagingSpec[];
  submitted: boolean;
  contact: {
    company: string;
    email: string;
    quotes_email: string;
    phone: string;
  };
};

export type VendorPricingSubmitInput = {
  warehouse_zips?: unknown;
  lead_time_days?: unknown;
  effective_date?: unknown;
  pricing_notes?: unknown;
  confirm_on_file?: unknown;
  adjustment_note?: unknown;
  missing_lines?: unknown;
  extra_lines?: unknown;
  on_file_lines?: unknown;
  packaging_specs?: unknown;
  filename?: string | null;
  contentType?: string | null;
  fileBytes?: Buffer | null;
};

export type AdminMagicLinkSummary = {
  status: MagicLinkStatus;
  status_label: string;
  url: string | null;
  token: string | null;
  priority_note: string | null;
  expires_at: string | null;
  last_opened_at: string | null;
  submitted_at: string | null;
  pending_submission: AdminPendingSubmission | null;
};

export type AdminPendingSubmission = {
  id: string;
  status: string;
  source: string;
  effective_date: string | null;
  warehouse_zips: string[];
  lead_time_days: number | null;
  uploaded_file_url: string | null;
  confirm_on_file: boolean;
  adjustment_note: string | null;
  line_count: number;
  lines: PortalPriceLine[];
  packaging_specs: PortalPackagingSpec[];
  created_at: string;
};

type MemoryDb = {
  links: VendorPricingMagicLink[];
  packaging: WirePackagingSpec[];
};

const globalStore = globalThis as typeof globalThis & { __banditVendorPricingMagic?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditVendorPricingMagic) {
    globalStore.__banditVendorPricingMagic = { links: [], packaging: [] };
  }
  return globalStore.__banditVendorPricingMagic;
}

export function resetVendorPricingMagicStoreForTests(): void {
  globalStore.__banditVendorPricingMagic = { links: [], packaging: [] };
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

export function generateVendorPricingMagicToken(): string {
  return randomBytes(32).toString("hex");
}

export function isVendorPricingMagicToken(value: string | null | undefined): boolean {
  return Boolean(value && /^[a-f0-9]{32,128}$/i.test(value.trim()));
}

export function vendorPricingMagicUrl(token: string): string {
  return `${getSiteBaseUrl()}${VENDOR_PRICING_MAGIC_PATH}/${encodeURIComponent(token)}`;
}

export function vendorPricingContact() {
  return {
    company: BRAND.legalName,
    email: BANDIT_JASON_EMAIL,
    quotes_email: BANDIT_QUOTES_EMAIL,
    phone: BRAND.phoneDisplayIntl,
  };
}

function mapLink(row: Record<string, unknown>): VendorPricingMagicLink {
  return {
    id: String(row.id),
    token: String(row.token),
    vendor_id: String(row.vendor_id),
    priority_note: row.priority_note ? String(row.priority_note) : null,
    expires_at: row.expires_at ? String(row.expires_at) : null,
    revoked_at: row.revoked_at ? String(row.revoked_at) : null,
    last_opened_at: row.last_opened_at ? String(row.last_opened_at) : null,
    submitted_at: row.submitted_at ? String(row.submitted_at) : null,
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

function cleanText(value: unknown, max = 400): string | null {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return text || null;
}

function asPrice(value: unknown): string | null {
  if (value == null || value === "") return null;
  const n = Number(String(value).replace(/[$,]/g, ""));
  if (!Number.isFinite(n) || n < 0) return null;
  return String(n);
}

function moneyNumber(value: string | null | undefined): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function emptyMissingLines(): PortalPriceLine[] {
  const lines: PortalPriceLine[] = [];
  for (const gauge of ["10", "11", "12"]) {
    lines.push({
      id: `box-${gauge}`,
      family: "box_wire",
      sku: `BW-BX-${gauge}BA-100`,
      description: `${gauge} ga Black Annealed Auto-Tie Box Wire`,
      gauge: `${gauge} ga`,
      finish: "Black Annealed",
      unit: "100 lb carton",
      price: null,
      carton_price: null,
      skid_price: null,
      cartons_per_skid: null,
      stem_1800_price: null,
      stem_2000_price: null,
      notes: null,
    });
    lines.push({
      id: `box-${gauge}-50`,
      family: "box_wire",
      sku: `BW-BX-${gauge}BA-50`,
      description: `${gauge} ga Black Annealed Auto-Tie Box Wire · 50 lb carton`,
      gauge: `${gauge} ga`,
      finish: "Black Annealed",
      unit: "50 lb carton",
      price: null,
      carton_price: null,
      skid_price: null,
      cartons_per_skid: null,
      stem_1800_price: null,
      stem_2000_price: null,
      notes: null,
    });
  }
  for (const gauge of ["10", "11", "12"]) {
    lines.push({
      id: `stand-${gauge}`,
      family: "stand_wire",
      sku: `BW-ST-${gauge}BA-1800`,
      description: `${gauge} ga Black Annealed Stand / Stump / Tall Stem Wire`,
      gauge: `${gauge} ga`,
      finish: "Black Annealed",
      unit: "stem",
      price: null,
      carton_price: null,
      skid_price: null,
      cartons_per_skid: null,
      stem_1800_price: null,
      stem_2000_price: null,
      notes: "Quote 1,800 lb and/or 2,000 lb stems",
    });
  }
  const doubleLoop = [
    { gauge: "13", length: "14 ft" },
    { gauge: "14", length: "14 ft" },
    { gauge: "12", length: "14 ft" },
    { gauge: "13", length: "13 ft" },
  ];
  for (const row of doubleLoop) {
    lines.push({
      id: `double-${row.gauge}-${row.length.replace(/\s+/g, "")}`,
      family: "double_loop",
      sku: null,
      description: `${row.gauge} ga Double-Loop Bale Ties · ${row.length}`,
      gauge: `${row.gauge} ga`,
      finish: "Galvanized",
      unit: "bundle",
      price: null,
      carton_price: null,
      skid_price: null,
      cartons_per_skid: null,
      stem_1800_price: null,
      stem_2000_price: null,
      notes: "Standard OCC gauge/length",
    });
  }
  return lines;
}

function emptyPackagingSpecs(existing?: Record<PackagingFamily, WirePackagingSpec>): PortalPackagingSpec[] {
  return PACKAGING_FAMILIES.map((family) => {
    const spec = existing?.[family] ?? DEFAULT_WIRE_PACKAGING_SPECS[family];
    return {
      family,
      label: PACKAGING_FAMILY_LABELS[family],
      units_per_pallet: spec.units_per_pallet != null ? String(spec.units_per_pallet) : "",
      pallet_length_in: spec.pallet_length_in != null ? String(spec.pallet_length_in) : "",
      pallet_width_in: spec.pallet_width_in != null ? String(spec.pallet_width_in) : "",
      pallet_height_in: spec.pallet_height_in != null ? String(spec.pallet_height_in) : "",
      pallet_tare_lb: spec.pallet_tare_lb != null ? String(spec.pallet_tare_lb) : "",
      freight_class: spec.freight_class ?? "",
      nmfc_item_code: spec.nmfc_item_code ?? "",
      nmfc_sub_code: spec.nmfc_sub_code ?? "",
      is_stackable: spec.verified ? (spec.is_stackable ? "yes" : "no") : "",
    };
  });
}

function lineFromUnknown(raw: unknown, fallbackFamily: PortalPriceLine["family"] = "extra"): PortalPriceLine | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const description = cleanText(row.description ?? row.rawDescription ?? row.name ?? row.sku, 240);
  if (!description && !row.sku && !row.catalogSku) return null;
  return {
    id: String(row.id || randomUUID()),
    family: (typeof row.family === "string" ? row.family : fallbackFamily) as PortalPriceLine["family"],
    sku: cleanText(row.sku ?? row.catalogSku ?? row.vendorCode, 40),
    description: description || String(row.sku || row.catalogSku || "Quoted line"),
    gauge: cleanText(row.gauge, 20),
    finish: cleanText(row.finish, 40),
    unit: cleanText(row.unit ?? row.originalUnit, 40),
    price: asPrice(row.price ?? row.originalPrice ?? row.unitCost),
    carton_price: asPrice(row.carton_price ?? row.cartonPrice),
    skid_price: asPrice(row.skid_price ?? row.skidPrice),
    cartons_per_skid: asPrice(row.cartons_per_skid ?? row.cartonsPerSkid),
    stem_1800_price: asPrice(row.stem_1800_price ?? row.stem1800Price),
    stem_2000_price: asPrice(row.stem_2000_price ?? row.stem2000Price),
    notes: cleanText(row.notes, 240),
  };
}

function lineHasQuote(line: PortalPriceLine): boolean {
  return Boolean(
    line.price || line.carton_price || line.skid_price || line.stem_1800_price || line.stem_2000_price || line.cartons_per_skid
  );
}

function packagingFromUnknown(raw: unknown): PortalPackagingSpec[] {
  const blanks = emptyPackagingSpecs();
  if (!Array.isArray(raw)) return blanks;
  return blanks.map((blank) => {
    const match = raw.find((row) => row && typeof row === "object" && (row as { family?: string }).family === blank.family) as
      | Record<string, unknown>
      | undefined;
    if (!match) return blank;
    const stackable = String(match.is_stackable ?? match.isStackable ?? "").toLowerCase();
    return {
      ...blank,
      units_per_pallet: cleanText(match.units_per_pallet ?? match.unitsPerPallet, 12) ?? "",
      pallet_length_in: cleanText(match.pallet_length_in ?? match.palletLengthIn, 12) ?? "",
      pallet_width_in: cleanText(match.pallet_width_in ?? match.palletWidthIn, 12) ?? "",
      pallet_height_in: cleanText(match.pallet_height_in ?? match.palletHeightIn, 12) ?? "",
      pallet_tare_lb: cleanText(match.pallet_tare_lb ?? match.palletTareLb, 12) ?? "",
      freight_class: cleanText(match.freight_class ?? match.freightClass, 12) ?? "",
      nmfc_item_code: cleanText(match.nmfc_item_code ?? match.nmfcItemCode, 20) ?? "",
      nmfc_sub_code: cleanText(match.nmfc_sub_code ?? match.nmfcSubCode, 12) ?? "",
      is_stackable: stackable === "yes" || stackable === "true" ? "yes" : stackable === "no" || stackable === "false" ? "no" : "",
    };
  });
}

function packagingHasValues(spec: PortalPackagingSpec): boolean {
  return Boolean(
    spec.units_per_pallet ||
      spec.pallet_length_in ||
      spec.pallet_width_in ||
      spec.pallet_height_in ||
      spec.pallet_tare_lb ||
      spec.freight_class ||
      spec.nmfc_item_code ||
      spec.nmfc_sub_code ||
      spec.is_stackable
  );
}

function toNormalizedRow(line: PortalPriceLine, index: number): NormalizedVendorPriceRow | null {
  const price =
    moneyNumber(line.price) ??
    moneyNumber(line.carton_price) ??
    moneyNumber(line.stem_1800_price) ??
    moneyNumber(line.stem_2000_price) ??
    moneyNumber(line.skid_price);
  if (price == null) return null;
  const productType =
    line.family === "box_wire" ? "box_wire" : line.family === "stand_wire" ? "stand_wire" : line.family === "double_loop" ? "other" : "other";
  const finish =
    line.finish?.toLowerCase().includes("black")
      ? "black_annealed"
      : line.finish?.toLowerCase().includes("galv")
        ? "galvanized"
        : "unknown";
  const unit =
    line.family === "box_wire"
      ? "/box"
      : line.family === "stand_wire"
        ? "/spool"
        : line.unit?.includes("lb")
          ? "/lb"
          : "/bndl";
  return {
    id: line.id || `portal-${index}`,
    sheetName: "magic_link",
    rowIndex: index,
    vendorCode: line.sku,
    rawDescription: line.description,
    catalogSku: line.sku && getWireSku(line.sku) ? getWireSku(line.sku)!.sku : null,
    catalogSkuSuggested: null,
    productType,
    finish,
    gauge: line.gauge ? Number(String(line.gauge).replace(/[^\d.]/g, "")) || null : null,
    lengthFt: null,
    piecesPerBundle: null,
    weightLb: line.family === "box_wire" ? 100 : line.family === "stand_wire" ? 1800 : null,
    weightSource: null,
    bundlesPerPallet: moneyNumber(line.cartons_per_skid),
    originalPrice: price,
    originalUnit: unit,
    quantityTier: line.family === "box_wire" ? "box" : "any",
    normalizedPricePerLb: null,
    freightTerms: null,
    moq: null,
    warnings: [],
    suggestedFields: {
      carton_price: line.carton_price,
      skid_price: line.skid_price,
      cartons_per_skid: line.cartons_per_skid,
      stem_1800_price: line.stem_1800_price,
      stem_2000_price: line.stem_2000_price,
      family: line.family,
    },
    retailPreview: {
      margin: 0,
      impliedRetail: 0,
      impliedRetailPerLb: null,
      currentRetail: null,
      currentRetailLabel: null,
    },
  };
}

function linesFromSubmission(submission: VendorPriceSubmission): PortalPriceLine[] {
  const lines: PortalPriceLine[] = [];
  if (Array.isArray(submission.parsed_line_items)) {
    for (const raw of submission.parsed_line_items) {
      const mapped = lineFromUnknown(raw, "on_file");
      if (mapped) {
        if (!mapped.price && raw && typeof raw === "object" && "originalPrice" in (raw as object)) {
          mapped.price = asPrice((raw as { originalPrice?: unknown }).originalPrice);
        }
        if (!mapped.description && raw && typeof raw === "object") {
          mapped.description = String((raw as { rawDescription?: unknown }).rawDescription || mapped.sku || "On-file SKU");
        }
        lines.push({ ...mapped, family: mapped.family === "extra" ? "on_file" : mapped.family });
      }
    }
  }
  const overrides = submission.parsed_sku_overrides || {};
  for (const [sku, value] of Object.entries(overrides)) {
    if (lines.some((line) => line.sku === sku)) continue;
    const catalog = getWireSku(sku);
    const override = value && typeof value === "object" ? (value as Record<string, unknown>) : { price: value };
    lines.push({
      id: `sku-${sku}`,
      family: "on_file",
      sku,
      description: catalog?.name || sku,
      gauge: catalog ? `${catalog.gauge} ga` : null,
      finish: catalog?.finish ?? null,
      unit: "/bndl",
      price: asPrice(override.unitCost ?? override.price ?? override.fullPallet ?? override.underPallet ?? value),
      carton_price: null,
      skid_price: null,
      cartons_per_skid: null,
      stem_1800_price: null,
      stem_2000_price: null,
      notes: null,
    });
  }
  if (!lines.length) {
    if (submission.parsed_full_pallet_per_lb != null) {
      lines.push({
        id: "rate-full-pallet",
        family: "on_file",
        sku: null,
        description: "Full pallet single-loop",
        gauge: null,
        finish: "Galvanized",
        unit: "/lb",
        price: String(submission.parsed_full_pallet_per_lb),
        carton_price: null,
        skid_price: null,
        cartons_per_skid: null,
        stem_1800_price: null,
        stem_2000_price: null,
        notes: null,
      });
    }
    if (submission.parsed_under_pallet_per_lb != null) {
      lines.push({
        id: "rate-under-pallet",
        family: "on_file",
        sku: null,
        description: "Under pallet single-loop",
        gauge: null,
        finish: "Galvanized",
        unit: "/lb",
        price: String(submission.parsed_under_pallet_per_lb),
        carton_price: null,
        skid_price: null,
        cartons_per_skid: null,
        stem_1800_price: null,
        stem_2000_price: null,
        notes: null,
      });
    }
    if (submission.parsed_box_per_100lb != null) {
      lines.push({
        id: "rate-box",
        family: "on_file",
        sku: null,
        description: "Box wire 100 lb carton",
        gauge: null,
        finish: "Black Annealed",
        unit: "/box",
        price: String(submission.parsed_box_per_100lb),
        carton_price: String(submission.parsed_box_per_100lb),
        skid_price: null,
        cartons_per_skid: null,
        stem_1800_price: null,
        stem_2000_price: null,
        notes: null,
      });
    }
    if (submission.parsed_stump_per_spool != null) {
      lines.push({
        id: "rate-stump",
        family: "on_file",
        sku: null,
        description: "Stump / stand wire spool",
        gauge: null,
        finish: null,
        unit: "/spool",
        price: String(submission.parsed_stump_per_spool),
        carton_price: null,
        skid_price: null,
        cartons_per_skid: null,
        stem_1800_price: String(submission.parsed_stump_per_spool),
        stem_2000_price: null,
        notes: null,
      });
    }
  }
  return lines;
}

async function latestSubmissionForVendor(vendor: VendorRecord): Promise<VendorPriceSubmission | null> {
  const submissions = await listSubmissions();
  const profiles = await listVendorProfiles().catch(() => []);
  const email = vendor.email?.trim().toLowerCase() ?? "";
  const profile =
    profiles.find((row) => row.id === vendor.id) ||
    profiles.find((row) => row.vendor_name.trim().toLowerCase() === vendor.name.trim().toLowerCase()) ||
    (email ? profiles.find((row) => row.allowed_emails.map((value) => value.trim().toLowerCase()).includes(email)) : undefined);

  const matched = submissions.filter((row) => {
    if (row.canonical_vendor_id && row.canonical_vendor_id === vendor.id) return true;
    if (row.vendor_id && row.vendor_id === vendor.id) return true;
    if (profile && row.vendor_id === profile.id) return true;
    return false;
  });
  return matched[0] ?? null;
}

async function onFileLinesForVendor(vendor: VendorRecord, submission: VendorPriceSubmission | null): Promise<PortalPriceLine[]> {
  if (submission) {
    const fromSubmission = linesFromSubmission(submission);
    if (fromSubmission.length) return fromSubmission;
  }
  const skuPrices = await listVendorSkuPrices({ vendorId: vendor.id, status: "active" }).catch(() => []);
  return skuPrices.map((row) => ({
    id: row.id,
    family: "on_file" as const,
    sku: row.catalog_sku || row.vendor_code,
    description: row.raw_description || row.catalog_sku || "On-file SKU",
    gauge: row.gauge != null ? `${row.gauge} ga` : null,
    finish: row.finish,
    unit: row.original_unit,
    price: String(row.original_price),
    carton_price: row.product_type === "box_wire" ? String(row.original_price) : null,
    skid_price: null,
    cartons_per_skid: row.bundles_per_pallet != null ? String(row.bundles_per_pallet) : null,
    stem_1800_price: row.product_type === "stand_wire" ? String(row.original_price) : null,
    stem_2000_price: null,
    notes: null,
  }));
}

function onFileStatus(submission: VendorPriceSubmission | null, lineCount: number): VendorPricingPublicView["on_file_status"] {
  if (!submission && lineCount === 0) return "none";
  if (!submission) return "approved";
  if (submission.status === "pending_approval" || submission.status === "rejected") return "benchmark";
  return "approved";
}

function onFileLabel(status: VendorPricingPublicView["on_file_status"]): string {
  if (status === "approved") return "Approved on-file pricing";
  if (status === "benchmark") return "Unconfirmed benchmark pricing";
  return "No pricing currently on file";
}

async function listLinks(): Promise<VendorPricingMagicLink[]> {
  const client = db();
  if (!client) return [...memoryDb().links].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const { data, error } = await client.from("vendor_pricing_magic_links").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((row) => mapLink(row as Record<string, unknown>));
}

async function getLinkByToken(token: string): Promise<VendorPricingMagicLink | null> {
  const needle = token.trim();
  const client = db();
  if (!client) return memoryDb().links.find((row) => row.token === needle) ?? null;
  const { data, error } = await client.from("vendor_pricing_magic_links").select("*").eq("token", needle).maybeSingle();
  if (error) throw error;
  return data ? mapLink(data as Record<string, unknown>) : null;
}

async function saveLink(link: VendorPricingMagicLink): Promise<VendorPricingMagicLink> {
  const client = db();
  if (!client) {
    const index = memoryDb().links.findIndex((row) => row.id === link.id);
    if (index >= 0) memoryDb().links[index] = link;
    else memoryDb().links.unshift(link);
    return link;
  }
  const { data, error } = await client.from("vendor_pricing_magic_links").upsert(link).select("*").single();
  if (error) throw error;
  return mapLink(data as Record<string, unknown>);
}

function linkIsExpired(link: VendorPricingMagicLink, now = Date.now()): boolean {
  return Boolean(link.expires_at && new Date(link.expires_at).getTime() < now);
}

function linkIsUsable(link: VendorPricingMagicLink): boolean {
  return !link.revoked_at && !linkIsExpired(link);
}

export function magicLinkStatus(link: VendorPricingMagicLink | null, pending: VendorPriceSubmission | null): MagicLinkStatus {
  if (!link) return "none";
  if (link.revoked_at) return "revoked";
  if (linkIsExpired(link)) return "expired";
  if (pending && pending.status === "pending_approval" && (pending.magic_link_id === link.id || link.submitted_at)) {
    return "submitted_pending";
  }
  if (link.submitted_at) return "submitted";
  if (link.last_opened_at) return "opened";
  return "active";
}

export function magicLinkStatusLabel(status: MagicLinkStatus): string {
  if (status === "active") return "Active";
  if (status === "opened") return "Opened";
  if (status === "submitted_pending") return "Submitted — Pending Review";
  if (status === "submitted") return "Submitted";
  if (status === "expired") return "Expired";
  if (status === "revoked") return "Revoked";
  return "No link";
}

async function latestLinkForVendor(vendorId: string): Promise<VendorPricingMagicLink | null> {
  const links = await listLinks();
  return links.find((row) => row.vendor_id === vendorId && !row.revoked_at) ?? links.find((row) => row.vendor_id === vendorId) ?? null;
}

async function pendingSubmissionForVendor(vendor: VendorRecord): Promise<VendorPriceSubmission | null> {
  const latest = await latestSubmissionForVendor(vendor);
  if (latest?.status === "pending_approval") return latest;
  const submissions = await listSubmissions("pending_approval");
  return (
    submissions.find((row) => row.canonical_vendor_id === vendor.id || row.vendor_id === vendor.id) ??
    null
  );
}

function adminPendingFromSubmission(submission: VendorPriceSubmission): AdminPendingSubmission {
  const lines = linesFromSubmission(submission);
  return {
    id: submission.id,
    status: submission.status,
    source: submission.source,
    effective_date: submission.effective_date,
    warehouse_zips: submission.warehouse_zips ?? [],
    lead_time_days: submission.lead_time_days ?? null,
    uploaded_file_url: submission.uploaded_file_url ?? null,
    confirm_on_file: Boolean(submission.confirm_on_file),
    adjustment_note: submission.adjustment_note ?? null,
    line_count: lines.length,
    lines,
    packaging_specs: packagingFromUnknown(submission.packaging_specs),
    created_at: submission.created_at,
  };
}

export async function adminMagicLinkSummary(vendor: VendorRecord): Promise<AdminMagicLinkSummary> {
  const link = await latestLinkForVendor(vendor.id);
  const pending = await pendingSubmissionForVendor(vendor);
  const status = magicLinkStatus(link, pending);
  return {
    status,
    status_label: magicLinkStatusLabel(status),
    url: link && linkIsUsable(link) ? vendorPricingMagicUrl(link.token) : link ? vendorPricingMagicUrl(link.token) : null,
    token: link?.token ?? null,
    priority_note: link?.priority_note ?? null,
    expires_at: link?.expires_at ?? null,
    last_opened_at: link?.last_opened_at ?? null,
    submitted_at: link?.submitted_at ?? null,
    pending_submission: pending ? adminPendingFromSubmission(pending) : null,
  };
}

export async function attachMagicLinkSummaries<T extends VendorRecord>(
  vendors: T[]
): Promise<Array<T & { pricing_magic_link: AdminMagicLinkSummary }>> {
  return Promise.all(
    vendors.map(async (vendor) => ({
      ...vendor,
      pricing_magic_link: await adminMagicLinkSummary(vendor),
    }))
  );
}

export async function generateVendorPricingMagicLink(input: {
  vendorId: string;
  priorityNote?: string | null;
  expiresInDays?: number;
}): Promise<{ link: VendorPricingMagicLink; url: string; summary: AdminMagicLinkSummary }> {
  const vendor = await getVendor(input.vendorId);
  if (!vendor) throw new Error("Vendor not found.");
  const now = new Date();
  const existing = await listLinks();
  for (const link of existing.filter((row) => row.vendor_id === vendor.id && !row.revoked_at)) {
    await saveLink({ ...link, revoked_at: now.toISOString() });
  }
  const days = Math.min(90, Math.max(1, Number(input.expiresInDays) || 30));
  const created: VendorPricingMagicLink = {
    id: randomUUID(),
    token: generateVendorPricingMagicToken(),
    vendor_id: vendor.id,
    priority_note: cleanText(input.priorityNote, 400),
    expires_at: new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString(),
    revoked_at: null,
    last_opened_at: null,
    submitted_at: null,
    created_at: now.toISOString(),
  };
  const saved = await saveLink(created);
  return {
    link: saved,
    url: vendorPricingMagicUrl(saved.token),
    summary: await adminMagicLinkSummary(vendor),
  };
}

async function resolvePublicLink(token: string): Promise<
  | { ok: true; link: VendorPricingMagicLink; vendor: VendorRecord }
  | { ok: false; error: string; status: number }
> {
  if (!isVendorPricingMagicToken(token)) {
    return { ok: false, error: "This pricing link is invalid or has expired.", status: 404 };
  }
  const link = await getLinkByToken(token);
  if (!link || !linkIsUsable(link)) {
    return { ok: false, error: "This pricing link is invalid or has expired.", status: 404 };
  }
  const vendor = await getVendor(link.vendor_id);
  if (!vendor) {
    return { ok: false, error: "This pricing link is invalid or has expired.", status: 404 };
  }
  return { ok: true, link, vendor };
}

export async function loadPublicVendorPricing(token: string, options?: { markOpened?: boolean }): Promise<VendorPricingPublicView | null> {
  const resolved = await resolvePublicLink(token);
  if (!resolved.ok) return null;
  if (options?.markOpened !== false) {
    await saveLink({ ...resolved.link, last_opened_at: new Date().toISOString() });
  }
  const latest = await latestSubmissionForVendor(resolved.vendor);
  const onFile = await onFileLinesForVendor(resolved.vendor, latest);
  const status = onFileStatus(latest, onFile.length);
  const packaging = await loadWirePackagingSpecs().catch(() => DEFAULT_WIRE_PACKAGING_SPECS);
  return {
    vendor_name: resolved.vendor.name,
    contact_name: resolved.vendor.contact_name,
    priority_note: resolved.link.priority_note,
    warehouse_zips: resolved.vendor.warehouse_zips,
    lead_time_days: resolved.vendor.lead_time_days,
    effective_date: latest?.effective_date ?? null,
    pricing_notes: latest?.adjustment_note ?? null,
    on_file_status: status,
    on_file_label: onFileLabel(status),
    on_file_lines: onFile,
    missing_lines: emptyMissingLines(),
    packaging_specs: emptyPackagingSpecs(packaging),
    submitted: Boolean(resolved.link.submitted_at),
    contact: vendorPricingContact(),
  };
}

async function ensurePricingProfile(vendor: VendorRecord) {
  const profiles = await listVendorProfiles().catch(() => []);
  const email = vendor.email?.trim().toLowerCase() ?? "";
  const existing =
    profiles.find((row) => row.id === vendor.id) ||
    profiles.find((row) => row.vendor_name.trim().toLowerCase() === vendor.name.trim().toLowerCase()) ||
    (email ? profiles.find((row) => row.allowed_emails.map((value) => value.trim().toLowerCase()).includes(email)) : undefined);
  if (existing) return existing;
  return upsertVendorProfile({
    vendor_name: vendor.name,
    contact_name: vendor.contact_name,
    allowed_emails: email ? [email] : [],
    notes: "Created from vendor pricing magic link.",
  });
}

async function parseUploadedSheet(filename: string, bytes: Buffer): Promise<{
  rows: NormalizedVendorPriceRow[];
  parseError: string | null;
}> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".pdf")) {
    return { rows: [], parseError: null };
  }
  try {
    if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
      const parsed = parseGenericPriceSheet({ filename, csvText: bytes.toString("utf8") });
      if (parsed.rows.length) return { rows: parsed.rows, parseError: null };
    }
    const generic = parseGenericPriceSheet({ filename, content: bytes });
    if (generic.rows.length) return { rows: generic.rows, parseError: null };
    const legacy = parseVendorSubmission({
      attachments: [{ filename, content: bytes }],
    });
    const skuRows: NormalizedVendorPriceRow[] = Object.entries(legacy.skuOverrides || {}).map(([sku, override], index) => ({
      id: `legacy-${sku}`,
      sheetName: "upload",
      rowIndex: index,
      vendorCode: sku,
      rawDescription: sku,
      catalogSku: sku,
      catalogSkuSuggested: null,
      productType: "single_loop_bale_tie",
      finish: "galvanized",
      gauge: getWireSku(sku)?.gauge ?? null,
      lengthFt: getWireSku(sku)?.lengthFt ?? null,
      piecesPerBundle: getWireSku(sku)?.tiesPerBundle ?? null,
      weightLb: getWireSku(sku)?.weightLb ?? null,
      weightSource: "catalog_confirmed",
      bundlesPerPallet: getWireSku(sku)?.bundlesPerGaylord ?? null,
      originalPrice: Number(override.fullPalletPriceUsd ?? override.underPalletPriceUsd ?? 0),
      originalUnit: "/bndl",
      quantityTier: "any",
      normalizedPricePerLb: null,
      freightTerms: null,
      moq: null,
      warnings: [],
      suggestedFields: {},
      retailPreview: {
        margin: 0,
        impliedRetail: 0,
        impliedRetailPerLb: null,
        currentRetail: null,
        currentRetailLabel: null,
      },
    }));
    return { rows: skuRows.filter((row) => row.originalPrice > 0), parseError: skuRows.length ? null : "No SKU rows were parsed from the uploaded sheet." };
  } catch (error) {
    return { rows: [], parseError: error instanceof Error ? error.message : "Unable to parse the uploaded sheet." };
  }
}

type SendEmailFn = (payload: EmailPayload) => Promise<EmailResult>;
let sendEmailImpl: SendEmailFn = sendEmail;

export function setVendorPricingMagicSendEmailForTests(fn: SendEmailFn | null): void {
  sendEmailImpl = fn ?? sendEmail;
}

async function notifyAdminOfPortalSubmission(vendor: VendorRecord, submission: VendorPriceSubmission, lineCount: number) {
  const url = `${getSiteBaseUrl()}/admin/vendors`;
  const text = [
    `${vendor.name} submitted pricing through a magic link.`,
    `Lines: ${lineCount}`,
    submission.warehouse_zips?.length ? `Warehouse ZIPs: ${submission.warehouse_zips.join(", ")}` : null,
    submission.uploaded_file_url ? `Uploaded file: ${submission.uploaded_file_url}` : null,
    `Review: ${url}`,
  ]
    .filter(Boolean)
    .join("\n");
  await sendEmailImpl({
    to: BANDIT_JASON_EMAIL,
    subject: `Vendor pricing submitted: ${vendor.name}`,
    text,
    html: wrapEmailHtml("Vendor pricing submitted", `<p>${text.replace(/\n/g, "<br/>")}</p>`),
    tags: ["vendor-pricing-magic-link"],
  }).catch((error) => console.error("vendor pricing magic link email failed", error));
}

export async function submitPublicVendorPricing(
  token: string,
  input: VendorPricingSubmitInput
): Promise<{ ok: true; view: VendorPricingPublicView } | { ok: false; error: string; status: number }> {
  const resolved = await resolvePublicLink(token);
  if (!resolved.ok) return resolved;

  const warehouseZips = parseWarehouseZips(input.warehouse_zips);
  const leadRaw = String(input.lead_time_days ?? "").trim();
  const leadTime = leadRaw === "" ? resolved.vendor.lead_time_days : Math.round(Number(leadRaw));
  if (leadRaw && (!Number.isFinite(leadTime) || (leadTime ?? 0) < 0)) {
    return { ok: false, error: "Enter a valid lead time in business days.", status: 400 };
  }

  const missing = Array.isArray(input.missing_lines)
    ? input.missing_lines.map((row) => lineFromUnknown(row)).filter((row): row is PortalPriceLine => Boolean(row))
    : [];
  const extra = Array.isArray(input.extra_lines)
    ? input.extra_lines.map((row) => lineFromUnknown(row, "extra")).filter((row): row is PortalPriceLine => Boolean(row))
    : [];
  const onFile = Array.isArray(input.on_file_lines)
    ? input.on_file_lines.map((row) => lineFromUnknown(row, "on_file")).filter((row): row is PortalPriceLine => Boolean(row))
    : [];
  const packaging = packagingFromUnknown(input.packaging_specs).filter(packagingHasValues);
  const confirmOnFile = Boolean(input.confirm_on_file);
  const adjustmentNote = cleanText(input.adjustment_note, 400);
  const pricingNotes = cleanText(input.pricing_notes, 800);
  const effectiveDate = cleanText(input.effective_date, 20);

  let uploadedRows: NormalizedVendorPriceRow[] = [];
  let parseError: string | null = null;
  let uploadedName: string | null = null;
  if (input.fileBytes && input.filename) {
    if (input.fileBytes.length > VENDOR_PRICING_FILE_MAX_BYTES) {
      return { ok: false, error: "Price sheet must be 10 MB or smaller.", status: 400 };
    }
    uploadedName = input.filename;
    const parsed = await parseUploadedSheet(input.filename, input.fileBytes);
    uploadedRows = parsed.rows;
    parseError = parsed.parseError;
  }

  const quotedLines = [...missing, ...extra, ...onFile].filter(lineHasQuote);
  if (!quotedLines.length && !uploadedName && !confirmOnFile && !packaging.length) {
    return {
      ok: false,
      error: "Add at least one price, confirm on-file pricing, upload a sheet, or enter pallet specs.",
      status: 400,
    };
  }

  const latest = await latestSubmissionForVendor(resolved.vendor);
  const confirmedLines = confirmOnFile && !onFile.length ? await onFileLinesForVendor(resolved.vendor, latest) : onFile;
  const portalLines = [...quotedLines, ...confirmedLines.filter((line) => !quotedLines.some((quoted) => quoted.id === line.id))];
  const normalized = [
    ...portalLines.map((line, index) => toNormalizedRow(line, index)).filter((row): row is NormalizedVendorPriceRow => Boolean(row)),
    ...uploadedRows,
  ];

  const profile = await ensurePricingProfile(resolved.vendor);
  const boxPrice = portalLines.find((line) => line.family === "box_wire" && (line.carton_price || line.price));
  const stumpPrice = portalLines.find((line) => line.family === "stand_wire" && (line.stem_1800_price || line.price));

  const submission = await insertSubmission({
    vendor_id: profile.id,
    source: "magic_link",
    sender_email: resolved.vendor.email,
    effective_date: effectiveDate,
    raw_subject: `Magic link pricing update from ${resolved.vendor.name}`,
    raw_text: pricingNotes,
    parsed_full_pallet_per_lb: latest?.parsed_full_pallet_per_lb ?? null,
    parsed_under_pallet_per_lb: latest?.parsed_under_pallet_per_lb ?? null,
    parsed_stump_per_spool: moneyNumber(stumpPrice?.stem_1800_price || stumpPrice?.price) ?? latest?.parsed_stump_per_spool ?? null,
    parsed_box_per_100lb: moneyNumber(boxPrice?.carton_price || boxPrice?.price) ?? latest?.parsed_box_per_100lb ?? null,
    parsed_sku_overrides: latest?.parsed_sku_overrides ?? {},
    parsed_line_items: normalized.length ? normalized : portalLines,
    validation_flags: parseError ? [{ code: "upload_parse", message: parseError, severity: "warning" }] : [],
    status: "pending_approval",
    notes: encodeSubmissionNotes({
      sourceFilename: uploadedName,
      spreadsheetAttached: Boolean(uploadedName),
      parseError,
      vendorNotes: [pricingNotes, adjustmentNote].filter(Boolean).join(" · ") || null,
    }),
    magic_link_id: resolved.link.id,
    packaging_specs: packaging,
    warehouse_zips: warehouseZips.length ? warehouseZips : resolved.vendor.warehouse_zips,
    uploaded_file_url: uploadedName,
    canonical_vendor_id: resolved.vendor.id,
    lead_time_days: leadTime ?? null,
    confirm_on_file: confirmOnFile,
    adjustment_note: adjustmentNote,
  });

  await saveLink({
    ...resolved.link,
    last_opened_at: resolved.link.last_opened_at ?? new Date().toISOString(),
    submitted_at: new Date().toISOString(),
  });
  await notifyAdminOfPortalSubmission(resolved.vendor, submission, normalized.length || portalLines.length);

  const view = await loadPublicVendorPricing(token, { markOpened: false });
  if (!view) return { ok: false, error: "This pricing link is invalid or has expired.", status: 404 };
  return { ok: true, view: { ...view, submitted: true } };
}

async function promotePackagingSpecs(specs: PortalPackagingSpec[]): Promise<number> {
  const complete = specs.filter(
    (spec) => spec.pallet_length_in && spec.pallet_width_in && spec.pallet_height_in && spec.pallet_tare_lb && spec.freight_class
  );
  if (!complete.length) return 0;
  const client = db();
  const now = new Date().toISOString();
  if (!client) {
    for (const spec of complete) {
      const next: WirePackagingSpec = {
        family: spec.family,
        pallet_length_in: Number(spec.pallet_length_in),
        pallet_width_in: Number(spec.pallet_width_in),
        pallet_height_in: Number(spec.pallet_height_in),
        pallet_tare_lb: Number(spec.pallet_tare_lb),
        units_per_pallet: spec.units_per_pallet ? Number(spec.units_per_pallet) : null,
        packaging_type: "Pallet",
        freight_class: spec.freight_class,
        nmfc_item_code: spec.nmfc_item_code || null,
        nmfc_sub_code: spec.nmfc_sub_code || null,
        is_stackable: spec.is_stackable === "yes",
        verified: true,
        notes: "Promoted from vendor magic-link submission.",
        updated_at: now,
      };
      const index = memoryDb().packaging.findIndex((row) => row.family === spec.family);
      if (index >= 0) memoryDb().packaging[index] = next;
      else memoryDb().packaging.push(next);
    }
    return complete.length;
  }
  for (const spec of complete) {
    const { error } = await client.from("wire_packaging_specs").upsert({
      family: spec.family,
      pallet_length_in: Number(spec.pallet_length_in),
      pallet_width_in: Number(spec.pallet_width_in),
      pallet_height_in: Number(spec.pallet_height_in),
      pallet_tare_lb: Number(spec.pallet_tare_lb),
      units_per_pallet: spec.units_per_pallet ? Number(spec.units_per_pallet) : null,
      packaging_type: "Pallet",
      freight_class: spec.freight_class,
      nmfc_item_code: spec.nmfc_item_code || null,
      nmfc_sub_code: spec.nmfc_sub_code || null,
      is_stackable: spec.is_stackable === "yes",
      verified: true,
      notes: "Promoted from vendor magic-link submission.",
      updated_at: now,
    });
    if (error) throw error;
  }
  return complete.length;
}

export async function reviewVendorPricingMagicSubmission(input: {
  vendorId: string;
  submissionId: string;
  decision: "approve" | "reject";
  updateWarehouseZips?: boolean;
  promotePackaging?: boolean;
}): Promise<{ submission: VendorPriceSubmission; promotedSpecs: number }> {
  const vendor = await getVendor(input.vendorId);
  if (!vendor) throw new Error("Vendor not found.");
  const submission = await getSubmission(input.submissionId);
  if (!submission) throw new Error("Submission not found.");
  if (submission.canonical_vendor_id && submission.canonical_vendor_id !== vendor.id && submission.vendor_id !== vendor.id) {
    const profiles = await listVendorProfiles().catch(() => []);
    const profile = profiles.find((row) => row.vendor_name.trim().toLowerCase() === vendor.name.trim().toLowerCase());
    if (!profile || submission.vendor_id !== profile.id) {
      throw new Error("Submission does not belong to this vendor.");
    }
  }

  if (input.decision === "reject") {
    const rejected = await updateSubmission(submission.id, {
      status: "rejected",
      reviewed_by: "jason",
      reviewed_at: new Date().toISOString(),
    });
    return { submission: rejected, promotedSpecs: 0 };
  }

  let approved = submission;
  try {
    approved = await decideSubmission({
      submissionId: submission.id,
      decision: "approve",
      reviewedBy: "jason",
    });
  } catch {
    approved = await updateSubmission(submission.id, {
      status: "approved",
      reviewed_by: "jason",
      reviewed_at: new Date().toISOString(),
    });
  }

  if (input.updateWarehouseZips !== false && (submission.warehouse_zips?.length || submission.lead_time_days != null)) {
    await updateVendorLogistics(vendor.id, {
      warehouse_zips: submission.warehouse_zips?.length ? submission.warehouse_zips : vendor.warehouse_zips,
      lead_time_days: submission.lead_time_days ?? vendor.lead_time_days,
    });
  }

  let promotedSpecs = 0;
  if (input.promotePackaging) {
    promotedSpecs = await promotePackagingSpecs(packagingFromUnknown(submission.packaging_specs));
  }
  return { submission: approved, promotedSpecs };
}

export async function listAdminVendorsWithMagicLinks() {
  const vendors = await listAllVendors();
  return attachMagicLinkSummaries(vendors);
}

export function promotedPackagingForTests(): WirePackagingSpec[] {
  return memoryDb().packaging;
}
