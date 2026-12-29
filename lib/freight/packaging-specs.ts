import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const PACKAGING_FAMILIES = [
  "single_loop_coiled_pallet",
  "single_loop_partial",
  "single_loop_straight",
  "double_loop_coiled_pallet",
  "box_wire_pallet",
  "box_wire_50_pallet",
  "stump_wire_pallet",
] as const;

export type PackagingFamily = (typeof PACKAGING_FAMILIES)[number];

export type WirePackagingSpec = {
  family: PackagingFamily;
  pallet_length_in: number | null;
  pallet_width_in: number | null;
  pallet_height_in: number | null;
  pallet_tare_lb: number | null;
  units_per_pallet: number | null;
  packaging_type: string | null;
  freight_class: string | null;
  nmfc_item_code: string | null;
  nmfc_sub_code: string | null;
  is_stackable: boolean;
  verified: boolean;
  notes: string | null;
  updated_at: string | null;
};

export const STRAIGHT_BUNDLE_SKUS = ["BW-SL-15GV-7F-500", "BW-SL-15GV-8F-500", "BW-SL-15GV-9F-500", "BW-SL-15GV-10F-500"] as const;

const SEED_NOTES: Record<PackagingFamily, string> = {
  single_loop_coiled_pallet:
    "Full gaylord of coiled/rolled single-loop bundles on a standard pallet. Mill pallet dimensions, tare, freight class, and NMFC are unverified.",
  single_loop_partial:
    "Partial single-loop bundle orders below a full gaylord. Pallet dimensions, tare, freight class, and NMFC are unverified.",
  single_loop_straight:
    "15 ga 500-count straight-bundle SKUs BW-SL-15GV-7F-500, BW-SL-15GV-8F-500, BW-SL-15GV-9F-500, and BW-SL-15GV-10F-500. Own product family; mill pack specs are unverified.",
  double_loop_coiled_pallet:
    "Double-loop bale ties ship coiled on standard pallets. Catalog does not currently stock double-loop; mill pack specs are unverified.",
  box_wire_pallet:
    "100 lb black annealed auto-tie box wire. 36 cartons per 48×42×48 in skid, 120 lb tare, 3,720 lb gross, Class 50, NMFC 107480.",
  box_wire_50_pallet:
    "50 lb black annealed auto-tie box wire. 45 cartons per 48×42×48 in skid, 120 lb tare, 2,370 lb gross, Class 50, NMFC 107480.",
  stump_wire_pallet:
    "Stand / stump / tall stem spools, about 1,800 lb. 48×42×48 in, Class 50, NMFC 107220. One spool per handling unit.",
};

function unverifiedSpec(family: PackagingFamily): WirePackagingSpec {
  return {
    family,
    pallet_length_in: null,
    pallet_width_in: null,
    pallet_height_in: null,
    pallet_tare_lb: null,
    units_per_pallet: null,
    packaging_type: "Pallet",
    freight_class: null,
    nmfc_item_code: null,
    nmfc_sub_code: null,
    is_stackable: false,
    verified: false,
    notes: SEED_NOTES[family],
    updated_at: null,
  };
}

function verifiedHorizontalSpec(
  family: PackagingFamily,
  unitsPerPallet: number,
  tareLb: number,
  nmfcItem: string
): WirePackagingSpec {
  return {
    family,
    pallet_length_in: 48,
    pallet_width_in: 42,
    pallet_height_in: 48,
    pallet_tare_lb: tareLb,
    units_per_pallet: unitsPerPallet,
    packaging_type: "Pallet",
    freight_class: "50",
    nmfc_item_code: nmfcItem,
    nmfc_sub_code: null,
    is_stackable: false,
    verified: true,
    notes: SEED_NOTES[family],
    updated_at: null,
  };
}

export const DEFAULT_WIRE_PACKAGING_SPECS: Record<PackagingFamily, WirePackagingSpec> = {
  single_loop_coiled_pallet: unverifiedSpec("single_loop_coiled_pallet"),
  single_loop_partial: unverifiedSpec("single_loop_partial"),
  single_loop_straight: unverifiedSpec("single_loop_straight"),
  double_loop_coiled_pallet: unverifiedSpec("double_loop_coiled_pallet"),
  box_wire_pallet: verifiedHorizontalSpec("box_wire_pallet", 36, 120, "107480"),
  box_wire_50_pallet: verifiedHorizontalSpec("box_wire_50_pallet", 45, 120, "107480"),
  stump_wire_pallet: verifiedHorizontalSpec("stump_wire_pallet", 1, 0, "107220"),
};

export function isPackagingFamily(value: unknown): value is PackagingFamily {
  return typeof value === "string" && (PACKAGING_FAMILIES as readonly string[]).includes(value);
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asInteger(value: unknown): number | null {
  const n = asNumber(value);
  if (n == null) return null;
  return Math.floor(n);
}

export function mapWirePackagingSpec(row: Record<string, unknown>): WirePackagingSpec | null {
  if (!isPackagingFamily(row.family)) return null;
  const fallback = DEFAULT_WIRE_PACKAGING_SPECS[row.family];
  return {
    family: row.family,
    pallet_length_in: asNumber(row.pallet_length_in),
    pallet_width_in: asNumber(row.pallet_width_in),
    pallet_height_in: asNumber(row.pallet_height_in),
    pallet_tare_lb: asNumber(row.pallet_tare_lb),
    units_per_pallet: asInteger(row.units_per_pallet),
    packaging_type: row.packaging_type == null ? fallback.packaging_type : String(row.packaging_type),
    freight_class: row.freight_class == null || row.freight_class === "" ? null : String(row.freight_class),
    nmfc_item_code: row.nmfc_item_code == null || row.nmfc_item_code === "" ? null : String(row.nmfc_item_code),
    nmfc_sub_code: row.nmfc_sub_code == null || row.nmfc_sub_code === "" ? null : String(row.nmfc_sub_code),
    is_stackable: Boolean(row.is_stackable),
    verified: Boolean(row.verified),
    notes: row.notes == null ? fallback.notes : String(row.notes),
    updated_at: row.updated_at == null ? null : String(row.updated_at),
  };
}

export function mergePackagingSpecs(
  rows: Array<Record<string, unknown> | WirePackagingSpec>
): Record<PackagingFamily, WirePackagingSpec> {
  const merged = { ...DEFAULT_WIRE_PACKAGING_SPECS };
  for (const row of rows) {
    const spec = mapWirePackagingSpec(row as Record<string, unknown>);
    if (spec) merged[spec.family] = spec;
  }
  return merged;
}

function db(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export async function loadWirePackagingSpecs(): Promise<Record<PackagingFamily, WirePackagingSpec>> {
  const client = db();
  if (!client) return { ...DEFAULT_WIRE_PACKAGING_SPECS };
  try {
    const { data, error } = await client.from("wire_packaging_specs").select("*");
    if (error || !data?.length) return { ...DEFAULT_WIRE_PACKAGING_SPECS };
    return mergePackagingSpecs(data as Array<Record<string, unknown>>);
  } catch {
    return { ...DEFAULT_WIRE_PACKAGING_SPECS };
  }
}

export function specIsComplete(spec: WirePackagingSpec): boolean {
  return (
    spec.pallet_length_in != null &&
    spec.pallet_width_in != null &&
    spec.pallet_height_in != null &&
    spec.pallet_tare_lb != null &&
    Boolean(spec.packaging_type) &&
    Boolean(spec.freight_class)
  );
}
