/**
 * Admin vendor price-sheet import workflow.
 * Saves private wholesale costs only. Never publishes customer retail.
 */
import { getActiveRetailSnapshot, getFallbackRetailSnapshot, type PublishedRetailSnapshot } from "@/lib/pricing";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import {
  applyReviewedRows,
  parseGenericPriceSheet,
  specMatchKey,
  type GenericPriceSheetParse,
  type NormalizedVendorPriceRow,
  type VendorPriceMapping,
} from "@/lib/vendor-price-sheet";
import {
  getVendorPriceMapping,
  listPricingVendors,
  listVendorSkuPrices,
  resolveCanonicalVendor,
  saveVendorSkuPrices,
  type PricingVendorOption,
  type VendorSkuPriceRecord,
} from "@/lib/vendor-sku-prices-store";
import { listPublishedRetail } from "@/lib/vendor-pricing-store";

export type PriceSheetPreview = GenericPriceSheetParse & {
  vendor: PricingVendorOption;
  savedMappingApplied: boolean;
  liveRetail: {
    source: PublishedRetailSnapshot["source"];
    underPalletRetailPerLb: number;
    fullPalletRetailPerLb: number;
    boxRetailPer100lb: number | null;
  };
};

export async function previewVendorPriceSheet(input: {
  vendorId: string;
  filename?: string | null;
  content?: Buffer;
  contentBase64?: string;
  csvText?: string;
  mapping?: VendorPriceMapping | null;
  catalogWeightConfirmed?: Record<string, boolean>;
}): Promise<PriceSheetPreview> {
  await ensurePublishedRetailRates();
  const vendor = await resolveCanonicalVendor(input.vendorId);
  const saved = input.mapping ?? (await getVendorPriceMapping(vendor.id));
  const snapshot = getActiveRetailSnapshot() ?? getFallbackRetailSnapshot();
  const parsed = parseGenericPriceSheet({
    filename: input.filename,
    content: input.content,
    contentBase64: input.contentBase64,
    csvText: input.csvText,
    mapping: saved,
    catalogWeightConfirmed: input.catalogWeightConfirmed,
    retailSnapshot: snapshot,
  });
  return {
    ...parsed,
    vendor,
    savedMappingApplied: Boolean(!input.mapping && saved),
    liveRetail: {
      source: snapshot.source,
      underPalletRetailPerLb: snapshot.underPalletRetailPerLb,
      fullPalletRetailPerLb: snapshot.fullPalletRetailPerLb,
      boxRetailPer100lb: snapshot.boxRetailPer100lb,
    },
  };
}

export async function commitVendorPriceSheet(input: {
  vendorId: string;
  filename?: string | null;
  content?: Buffer;
  contentBase64?: string;
  csvText?: string;
  mapping: VendorPriceMapping;
  reviewedRows?: Array<Partial<NormalizedVendorPriceRow> & { id: string }>;
  catalogWeightConfirmed?: Record<string, boolean>;
  effectiveDate?: string | null;
  expiresAt?: string | null;
  notes?: string | null;
  saveMapping?: boolean;
  status?: "draft" | "active";
}): Promise<{
  batchId: string;
  rowCount: number;
  publishedRetailUntouched: true;
  publishedRowCount: number;
}> {
  const preview = await previewVendorPriceSheet(input);
  const snapshot = getActiveRetailSnapshot() ?? getFallbackRetailSnapshot();
  const rows = input.reviewedRows?.length ? applyReviewedRows(preview, input.reviewedRows, snapshot) : preview.rows;
  if (!rows.length) throw new Error("No priced rows to save.");
  const saved = await saveVendorSkuPrices({
    vendorId: preview.vendor.id,
    rows,
    mapping: input.mapping,
    sourceFilename: input.filename ?? preview.filename,
    sourceKind: "admin_upload",
    effectiveDate: input.effectiveDate ?? preview.effectiveDate,
    expiresAt: input.expiresAt ?? null,
    notes: input.notes ?? null,
    status: input.status ?? "active",
    saveMapping: input.saveMapping ?? false,
  });
  const published = await listPublishedRetail();
  return {
    batchId: saved.batch.id,
    rowCount: saved.prices.length,
    publishedRetailUntouched: true,
    publishedRowCount: published.length,
  };
}

export type VendorCostComparisonCell = {
  vendorId: string;
  vendorName: string;
  vendorCode: string | null;
  catalogSku: string | null;
  originalPrice: number;
  originalUnit: string;
  normalizedPricePerLb: number | null;
  quantityTier: string;
  freightTerms: string | null;
};

export type VendorCostComparisonRow = {
  key: string;
  catalogSku: string | null;
  productType: string;
  finish: string;
  gauge: number | null;
  lengthFt: number | null;
  piecesPerBundle: number | null;
  cells: VendorCostComparisonCell[];
};

export async function compareVendorCosts(): Promise<{
  vendors: PricingVendorOption[];
  rows: VendorCostComparisonRow[];
}> {
  const vendors = await listPricingVendors();
  const prices = await listVendorSkuPrices({ status: "active" });
  const vendorName = (id: string) => vendors.find((vendor) => vendor.id === id)?.name ?? "Vendor";
  const grouped = new Map<string, VendorCostComparisonRow>();
  for (const price of prices) {
    const key = specMatchKey({
      productType: price.product_type,
      finish: price.finish,
      gauge: price.gauge,
      lengthFt: price.length_ft,
      piecesPerBundle: price.pieces_per_bundle,
      catalogSku: price.catalog_sku,
    });
    const existing = grouped.get(key) ?? {
      key,
      catalogSku: price.catalog_sku,
      productType: price.product_type,
      finish: price.finish,
      gauge: price.gauge,
      lengthFt: price.length_ft,
      piecesPerBundle: price.pieces_per_bundle,
      cells: [],
    };
    existing.cells.push(cellFromPrice(price, vendorName(price.vendor_id)));
    grouped.set(key, existing);
  }
  const rows = Array.from(grouped.values()).sort((a, b) => {
    const aSku = a.catalogSku || a.key;
    const bSku = b.catalogSku || b.key;
    return aSku.localeCompare(bSku);
  });
  return { vendors, rows };
}

function cellFromPrice(price: VendorSkuPriceRecord, vendorName: string): VendorCostComparisonCell {
  return {
    vendorId: price.vendor_id,
    vendorName,
    vendorCode: price.vendor_code,
    catalogSku: price.catalog_sku,
    originalPrice: price.original_price,
    originalUnit: price.original_unit,
    normalizedPricePerLb: price.normalized_price_per_lb,
    quantityTier: price.quantity_tier,
    freightTerms: price.freight_terms,
  };
}

export async function adminVendorCostPayload(vendorId?: string) {
  const vendors = await listPricingVendors();
  const prices = await listVendorSkuPrices({ vendorId, status: ["active", "draft"] });
  return { vendors, prices };
}
