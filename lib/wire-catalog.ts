import catalog from "./wire-catalog-data.json";
import { resolveBanditSku, skuAliasNeedles } from "./bandit-sku";

export type WireSku = {
  sku: string;
  gauge: number;
  gaugeLabel: string;
  lengthFt: number;
  lengthLabel: string;
  tiesPerBundle: number;
  weightLb: number;
  bundlesPerGaylord: number | null;
  packaging: string;
  finish: "Galvanized";
  format: "single-loop";
  name: string;
};

export const WIRE_CATALOG = catalog as WireSku[];

export const PRIMARY_GAUGES = [11, 12, 13, 14] as const;
export const ALL_GAUGES = Array.from(new Set(WIRE_CATALOG.map((p) => p.gauge))).sort((a, b) => a - b);
export const ALL_LENGTHS = Array.from(new Set(WIRE_CATALOG.map((p) => p.lengthFt))).sort((a, b) => a - b);
export const ALL_COUNTS = Array.from(new Set(WIRE_CATALOG.map((p) => p.tiesPerBundle))).sort((a, b) => a - b);

export function getWireSku(sku: string): WireSku | undefined {
  const canonical = resolveBanditSku(sku) ?? sku;
  return WIRE_CATALOG.find((p) => p.sku.toLowerCase() === canonical.toLowerCase());
}

export function filterWireCatalog(filters: {
  gauge?: number | null;
  lengthFt?: number | null;
  tiesPerBundle?: number | null;
  query?: string;
}): WireSku[] {
  const q = filters.query?.trim().toLowerCase() ?? "";
  const resolved = q ? resolveBanditSku(filters.query ?? "") : null;
  return WIRE_CATALOG.filter((p) => {
    if (filters.gauge != null && p.gauge !== filters.gauge) return false;
    if (filters.lengthFt != null && p.lengthFt !== filters.lengthFt) return false;
    if (filters.tiesPerBundle != null && p.tiesPerBundle !== filters.tiesPerBundle) return false;
    if (!q) return true;
    if (resolved && p.sku === resolved) return true;
    return (
      p.sku.toLowerCase().includes(q) ||
      p.name.toLowerCase().includes(q) ||
      p.gaugeLabel.includes(q) ||
      p.lengthLabel.includes(q) ||
      skuAliasNeedles(p.sku).some((alias) => alias.includes(q))
    );
  });
}

export type StumpSpool = {
  id: string;
  name: string;
  gauge: number;
  finish: "High Tensile" | "Black Annealed";
  weightLb: number;
  format: "stump-spool";
};

export const STUMP_SPOOLS: StumpSpool[] = [
  { id: "BW-ST-11HT-1800", name: "11 GA High Tensile Spool", gauge: 11, finish: "High Tensile", weightLb: 1800, format: "stump-spool" },
  { id: "BW-ST-12HT-1800", name: "12 GA High Tensile Spool", gauge: 12, finish: "High Tensile", weightLb: 1800, format: "stump-spool" },
  { id: "BW-ST-10BA-1800", name: "10 GA Black Annealed Stand / Stump / Tall Stem Spool", gauge: 10, finish: "Black Annealed", weightLb: 1800, format: "stump-spool" },
  { id: "BW-ST-11BA-1800", name: "11 GA Black Annealed Stand / Stump / Tall Stem Spool", gauge: 11, finish: "Black Annealed", weightLb: 1800, format: "stump-spool" },
];

export function getStumpSpool(id: string): StumpSpool | undefined {
  const canonical = resolveBanditSku(id) ?? id;
  return STUMP_SPOOLS.find((s) => s.id.toLowerCase() === canonical.toLowerCase());
}

export type BoxWire = {
  id: string;
  name: string;
  gauge: number;
  finish: "Black Annealed";
  weightLb: 50 | 100;
  cartonsPerSkid: 36 | 45;
  format: "box-wire";
};

export const BOX_WIRE: BoxWire[] = [
  { id: "BW-BX-10BA-100", name: "10 GA Black Annealed Auto-Tie Box Wire", gauge: 10, finish: "Black Annealed", weightLb: 100, cartonsPerSkid: 36, format: "box-wire" },
  { id: "BW-BX-11BA-100", name: "11 GA Black Annealed Auto-Tie Box Wire", gauge: 11, finish: "Black Annealed", weightLb: 100, cartonsPerSkid: 36, format: "box-wire" },
  { id: "BW-BX-12BA-100", name: "12 GA Black Annealed Auto-Tie Box Wire", gauge: 12, finish: "Black Annealed", weightLb: 100, cartonsPerSkid: 36, format: "box-wire" },
  { id: "BW-BX-10BA-50", name: "10 GA Black Annealed Auto-Tie Box Wire", gauge: 10, finish: "Black Annealed", weightLb: 50, cartonsPerSkid: 45, format: "box-wire" },
  { id: "BW-BX-11BA-50", name: "11 GA Black Annealed Auto-Tie Box Wire", gauge: 11, finish: "Black Annealed", weightLb: 50, cartonsPerSkid: 45, format: "box-wire" },
  { id: "BW-BX-12BA-50", name: "12 GA Black Annealed Auto-Tie Box Wire", gauge: 12, finish: "Black Annealed", weightLb: 50, cartonsPerSkid: 45, format: "box-wire" },
];

export function getBoxWire(id: string): BoxWire | undefined {
  const canonical = resolveBanditSku(id) ?? id;
  return BOX_WIRE.find((box) => box.id.toLowerCase() === canonical.toLowerCase());
}
