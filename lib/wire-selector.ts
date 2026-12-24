import { ALL_GAUGES, WIRE_CATALOG, getWireSku, type WireSku } from "./wire-catalog";

export const STANDARD_TIE_LENGTH_FT = 14;
export const STANDARD_TIES_PER_BUNDLE = 125;
export const DEFAULT_WIRE_SKU = "1414GV125";

export type WireSelection = {
  gauge: number;
  lengthFt: number;
  tiesPerBundle: number;
};

export type WireSelectorQuery = {
  sku?: string | null;
  gauge?: number | null;
  lengthFt?: number | null;
  tiesPerBundle?: number | null;
};

export type BalerWirePreset = {
  id: "60x30-standard" | "72x30-heavy" | "extra-heavy-plastics";
  label: string;
  detail: string;
  sku: string;
  gauge: number;
  lengthFt: number;
  tiesPerBundle: number;
};

const PRESET_CANDIDATES: Omit<BalerWirePreset, "sku" | "tiesPerBundle">[] = [
  {
    id: "60x30-standard",
    label: "60×30 Standard OCC",
    detail: "14 ga · 14 ft",
    gauge: 14,
    lengthFt: 14,
  },
  {
    id: "72x30-heavy",
    label: "72×30 / Heavy OCC",
    detail: "13 ga · 14 ft",
    gauge: 13,
    lengthFt: 14,
  },
  {
    id: "extra-heavy-plastics",
    label: "Extra-Heavy / Plastics",
    detail: "12 ga · 14 ft",
    gauge: 12,
    lengthFt: 14,
  },
];

function uniqueSorted(values: number[]): number[] {
  return Array.from(new Set(values)).sort((a, b) => a - b);
}

export function availableGauges(): number[] {
  return ALL_GAUGES;
}

export function lengthsForGauge(gauge: number): number[] {
  return uniqueSorted(WIRE_CATALOG.filter((p) => p.gauge === gauge).map((p) => p.lengthFt));
}

export function bundleCountsFor(gauge: number, lengthFt: number): number[] {
  return uniqueSorted(
    WIRE_CATALOG.filter((p) => p.gauge === gauge && p.lengthFt === lengthFt).map((p) => p.tiesPerBundle)
  );
}

export function findSkuForSelection(selection: WireSelection): WireSku | undefined {
  return WIRE_CATALOG.find(
    (p) =>
      p.gauge === selection.gauge &&
      p.lengthFt === selection.lengthFt &&
      p.tiesPerBundle === selection.tiesPerBundle
  );
}

export function selectionFromSku(sku: string | null | undefined): WireSelection | null {
  if (!sku) return null;
  const product = getWireSku(sku);
  if (!product) return null;
  return {
    gauge: product.gauge,
    lengthFt: product.lengthFt,
    tiesPerBundle: product.tiesPerBundle,
  };
}

export function closestLength(available: number[], preferred: number): number | null {
  if (!available.length) return null;
  if (available.includes(preferred)) return preferred;
  return available.reduce((best, length) => {
    const bestDelta = Math.abs(best - preferred);
    const nextDelta = Math.abs(length - preferred);
    if (nextDelta < bestDelta) return length;
    if (nextDelta === bestDelta) return Math.min(best, length);
    return best;
  });
}

export function preferBundleCount(counts: number[], preferred?: number | null): number | null {
  if (!counts.length) return null;
  if (preferred != null && counts.includes(preferred)) return preferred;
  if (counts.includes(STANDARD_TIES_PER_BUNDLE)) return STANDARD_TIES_PER_BUNDLE;
  return counts[0] ?? null;
}

export function snapLengthForGauge(gauge: number, previousLengthFt: number | null | undefined): number | null {
  const available = lengthsForGauge(gauge);
  if (!available.length) return null;
  if (previousLengthFt != null && available.includes(previousLengthFt)) return previousLengthFt;
  if (available.includes(STANDARD_TIE_LENGTH_FT)) return STANDARD_TIE_LENGTH_FT;
  return closestLength(available, previousLengthFt ?? STANDARD_TIE_LENGTH_FT);
}

export function resolveSelection(partial: {
  gauge?: number | null;
  lengthFt?: number | null;
  tiesPerBundle?: number | null;
}): WireSelection | null {
  const gauges = availableGauges();
  const gauge =
    partial.gauge != null && gauges.includes(partial.gauge)
      ? partial.gauge
      : gauges.includes(14)
        ? 14
        : gauges[0];
  if (gauge == null) return null;

  const lengthFt = snapLengthForGauge(gauge, partial.lengthFt ?? STANDARD_TIE_LENGTH_FT);
  if (lengthFt == null) return null;

  const tiesPerBundle = preferBundleCount(bundleCountsFor(gauge, lengthFt), partial.tiesPerBundle);
  if (tiesPerBundle == null) return null;

  return { gauge, lengthFt, tiesPerBundle };
}

export function applyGaugeChange(current: WireSelection, nextGauge: number): WireSelection {
  return (
    resolveSelection({
      gauge: nextGauge,
      lengthFt: current.lengthFt,
      tiesPerBundle: current.tiesPerBundle,
    }) ?? current
  );
}

export function applyLengthChange(current: WireSelection, nextLengthFt: number): WireSelection {
  return (
    resolveSelection({
      gauge: current.gauge,
      lengthFt: nextLengthFt,
      tiesPerBundle: current.tiesPerBundle,
    }) ?? current
  );
}

export function applyBundleChange(current: WireSelection, nextCount: number): WireSelection {
  return (
    resolveSelection({
      gauge: current.gauge,
      lengthFt: current.lengthFt,
      tiesPerBundle: nextCount,
    }) ?? current
  );
}

export function resolveInitialSelection(query: WireSelectorQuery = {}): WireSelection {
  const fromSku = selectionFromSku(query.sku);
  if (fromSku) return fromSku;

  const resolved = resolveSelection({
    gauge: query.gauge,
    lengthFt: query.lengthFt,
    tiesPerBundle: query.tiesPerBundle,
  });
  if (resolved && (query.gauge != null || query.lengthFt != null || query.tiesPerBundle != null)) {
    return resolved;
  }

  return selectionFromSku(DEFAULT_WIRE_SKU) ?? resolveSelection({}) ?? {
    gauge: WIRE_CATALOG[0]?.gauge ?? 14,
    lengthFt: WIRE_CATALOG[0]?.lengthFt ?? 14,
    tiesPerBundle: WIRE_CATALOG[0]?.tiesPerBundle ?? 125,
  };
}

function standardSkuFor(gauge: number, lengthFt: number): WireSku | undefined {
  const counts = bundleCountsFor(gauge, lengthFt);
  const ties = preferBundleCount(counts, STANDARD_TIES_PER_BUNDLE);
  if (ties == null) return undefined;
  return findSkuForSelection({ gauge, lengthFt, tiesPerBundle: ties });
}

export const BALER_WIRE_PRESETS: BalerWirePreset[] = PRESET_CANDIDATES.flatMap((preset) => {
  const product = standardSkuFor(preset.gauge, preset.lengthFt);
  if (!product) return [];
  return [
    {
      ...preset,
      sku: product.sku,
      tiesPerBundle: product.tiesPerBundle,
    },
  ];
});

export function searchWireSkus(query: string, limit = 5): WireSku[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const startsWith: WireSku[] = [];
  const includes: WireSku[] = [];
  for (const product of WIRE_CATALOG) {
    const sku = product.sku.toLowerCase();
    if (sku.startsWith(q)) startsWith.push(product);
    else if (
      sku.includes(q) ||
      product.name.toLowerCase().includes(q) ||
      `${product.gaugeLabel} ga`.includes(q) ||
      product.lengthLabel.toLowerCase().includes(q)
    ) {
      includes.push(product);
    }
  }
  return [...startsWith, ...includes].slice(0, limit);
}

export function formatGaugeLabel(gauge: number): string {
  const match = WIRE_CATALOG.find((p) => p.gauge === gauge);
  return `${match?.gaugeLabel ?? String(gauge)} ga`;
}

export function formatLengthLabel(lengthFt: number): string {
  const match = WIRE_CATALOG.find((p) => p.lengthFt === lengthFt);
  return match?.lengthLabel ?? `${lengthFt} ft`;
}

export function formatSelectionSummary(product: WireSku): string {
  return `${product.sku} · ${product.gaugeLabel} ga · ${product.lengthLabel} · ${product.tiesPerBundle} ties/bundle`;
}
