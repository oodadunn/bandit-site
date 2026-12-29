/**
 * Server-only loader for published customer retail rates.
 * Never returns vendor cost, vendor identity, or margin.
 */
import { applyRetailSnapshot, getFallbackRetailSnapshot, type PublishedRetailSnapshot, type SkuRetailOverride } from "@/lib/pricing";
import { resolveBanditSku } from "@/lib/bandit-sku";
import { getActivePublishedRetail } from "@/lib/vendor-pricing-store";
import { todayInChicago } from "@/lib/chicago-date";

const CACHE_MS = 15_000;
let cachedAt = 0;
let cachedSnapshot: PublishedRetailSnapshot | null = null;

function todayIso(): string {
  return todayInChicago();
}

function snapshotFromRow(row: {
  under_pallet_retail_per_lb: number;
  full_pallet_retail_per_lb: number;
  stump_retail_per_spool: number | null;
  box_retail_per_100lb: number | null;
  sku_retail_overrides: Record<string, unknown>;
  effective_date: string;
}): PublishedRetailSnapshot {
  const skuOverrides: Record<string, SkuRetailOverride> = {};
  for (const [sku, value] of Object.entries(row.sku_retail_overrides || {})) {
    if (!value || typeof value !== "object") continue;
    const rec = value as Record<string, unknown>;
    skuOverrides[resolveBanditSku(sku) ?? sku] = {
      underPalletUnitCents: rec.underPalletUnitCents != null ? Number(rec.underPalletUnitCents) : undefined,
      fullPalletUnitCents: rec.fullPalletUnitCents != null ? Number(rec.fullPalletUnitCents) : undefined,
    };
  }
  return {
    underPalletRetailPerLb: Number(row.under_pallet_retail_per_lb),
    fullPalletRetailPerLb: Number(row.full_pallet_retail_per_lb),
    stumpRetailPerSpool: row.stump_retail_per_spool != null ? Number(row.stump_retail_per_spool) : null,
    boxRetailPer100lb: row.box_retail_per_100lb != null ? Number(row.box_retail_per_100lb) : null,
    skuOverrides,
    source: "published",
    effectiveDate: row.effective_date,
  };
}

export async function loadPublishedRetailSnapshot(): Promise<PublishedRetailSnapshot> {
  try {
    const row = await getActivePublishedRetail(todayIso());
    if (!row) return getFallbackRetailSnapshot();
    return snapshotFromRow(row);
  } catch (error) {
    console.error("published retail load failed; using fallback", error);
    return getFallbackRetailSnapshot();
  }
}

export async function ensurePublishedRetailRates(): Promise<PublishedRetailSnapshot> {
  const now = Date.now();
  if (cachedSnapshot && now - cachedAt < CACHE_MS) {
    applyRetailSnapshot(cachedSnapshot);
    return cachedSnapshot;
  }
  const snapshot = await loadPublishedRetailSnapshot();
  cachedSnapshot = snapshot;
  cachedAt = now;
  applyRetailSnapshot(snapshot);
  return snapshot;
}

export function invalidatePublishedRetailCache(): void {
  cachedAt = 0;
  cachedSnapshot = null;
}
