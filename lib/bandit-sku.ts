/**
 * Bandit-native SKU identity.
 * Public catalog, quotes, Sales Orders, invoices, and customer emails use BW- SKUs.
 * Supplier/mill codes stay in this internal alias map for vendor POs, RFQs,
 * price-sheet matching, and silent repeat-buyer lookup.
 */
import catalog from "./wire-catalog-data.json";

export const BANDIT_SKU_PREFIX = "BW-";

export type BanditSkuFamily = "SL" | "DL" | "BX" | "ST";
export type BanditSkuFinish = "GV" | "BA" | "HT";
export type VendorSkuKey = "american-baling" | "accent";

type CatalogRow = {
  sku: string;
  gauge: number;
  gaugeLabel: string;
  lengthFt: number;
  tiesPerBundle: number;
  finish: string;
  format: string;
};

const WIRE_ROWS = catalog as CatalogRow[];

const BOX_ROWS = [
  { id: "BW-BX-10BA-100", gauge: 10, finish: "BA" as const, weightLb: 100, legacyIds: ["BOX-10-BA-100"] },
  { id: "BW-BX-11BA-100", gauge: 11, finish: "BA" as const, weightLb: 100, legacyIds: ["BOX-11-BA-100"] },
  { id: "BW-BX-12BA-100", gauge: 12, finish: "BA" as const, weightLb: 100, legacyIds: ["BOX-12-BA-100"] },
  { id: "BW-BX-10BA-50", gauge: 10, finish: "BA" as const, weightLb: 50, legacyIds: ["BOX-10-BA-50"] },
  { id: "BW-BX-11BA-50", gauge: 11, finish: "BA" as const, weightLb: 50, legacyIds: ["BOX-11-BA-50"] },
  { id: "BW-BX-12BA-50", gauge: 12, finish: "BA" as const, weightLb: 50, legacyIds: ["BOX-12-BA-50"] },
] as const;

const SPOOL_ROWS = [
  { id: "BW-ST-11HT-1800", gauge: 11, finish: "HT" as const, weightLb: 1800, legacyIds: ["HT-11-1800"] },
  { id: "BW-ST-12HT-1800", gauge: 12, finish: "HT" as const, weightLb: 1800, legacyIds: ["HT-12-1800"] },
  { id: "BW-ST-10BA-1800", gauge: 10, finish: "BA" as const, weightLb: 1800, legacyIds: ["BA-10-1800"] },
  { id: "BW-ST-11BA-1800", gauge: 11, finish: "BA" as const, weightLb: 1800, legacyIds: ["BA-11-1800"] },
] as const;

export function gaugeSkuCode(gauge: number): string {
  if (gauge === 12.5) return "12H";
  if (gauge === 13.5) return "13H";
  if (gauge === 14.5) return "14H";
  return String(Math.round(gauge));
}

export function lengthSkuCode(lengthFt: number): string {
  if (lengthFt === 21.5) return "21H5";
  return String(Math.round(lengthFt));
}

export function finishSkuCode(finish: string): BanditSkuFinish {
  const value = finish.trim().toLowerCase();
  if (value.includes("high")) return "HT";
  if (value.includes("black") || value.includes("anneal")) return "BA";
  return "GV";
}

export function formatSingleLoopSku(input: {
  gauge: number;
  finish?: string;
  lengthFt: number;
  tiesPerBundle: number;
  family?: "SL" | "DL";
}): string {
  const family = input.family ?? "SL";
  const finish = finishSkuCode(input.finish ?? "Galvanized");
  return `BW-${family}-${gaugeSkuCode(input.gauge)}${finish}-${lengthSkuCode(input.lengthFt)}F-${input.tiesPerBundle}`;
}

export function formatBoxSku(gauge: number, weightLb: number, finish = "Black Annealed"): string {
  return `BW-BX-${gaugeSkuCode(gauge)}${finishSkuCode(finish)}-${weightLb}`;
}

export function formatSpoolSku(gauge: number, finish: string, weightLb: number): string {
  return `BW-ST-${gaugeSkuCode(gauge)}${finishSkuCode(finish)}-${weightLb}`;
}

function millGaugeCode(gauge: number): string {
  if (Number.isInteger(gauge)) return String(gauge);
  return String(gauge).replace(".", "");
}

function millLengthCode(lengthFt: number): string {
  if (lengthFt === 21.5) return "216";
  return String(Math.round(lengthFt));
}

export function americanBalingSkuForTie(input: {
  gauge: number;
  lengthFt: number;
  tiesPerBundle: number;
  finish?: string;
}): string {
  const finish = finishSkuCode(input.finish ?? "Galvanized");
  return `${millLengthCode(input.lengthFt)}${millGaugeCode(input.gauge)}${finish}${input.tiesPerBundle}`;
}

export function accentSkuForTie(input: { gauge: number; gaugeLabel?: string; lengthFt: number; tiesPerBundle: number }): string {
  const gauge = input.gaugeLabel ?? (Number.isInteger(input.gauge) ? String(input.gauge) : String(input.gauge));
  const length = Number.isInteger(input.lengthFt) ? String(input.lengthFt) : String(input.lengthFt);
  return `${gauge}x${length}x${input.tiesPerBundle}`;
}

function normalizeSkuInput(value: string): string {
  return value.trim().replace(/\s+/g, "").toUpperCase();
}

function compactAlias(value: string): string {
  return normalizeSkuInput(value).replace(/[×X]/g, "X");
}

type AliasRecord = {
  banditSku: string;
  aliases: string[];
  vendorSkus: Partial<Record<VendorSkuKey, string>>;
};

function buildAliasRecords(): AliasRecord[] {
  const records: AliasRecord[] = [];

  for (const row of WIRE_ROWS) {
    const mill = americanBalingSkuForTie(row);
    const accent = accentSkuForTie(row);
    const accentCompact = accent.replace(/\./g, "");
    records.push({
      banditSku: row.sku,
      aliases: [row.sku, mill, accent, accentCompact, accent.replace(/X/gi, "×")],
      vendorSkus: {
        "american-baling": mill,
        accent,
      },
    });
  }

  for (const row of BOX_ROWS) {
    records.push({
      banditSku: row.id,
      aliases: [row.id, ...row.legacyIds],
      vendorSkus: {
        "american-baling": row.legacyIds[0],
        accent: row.id,
      },
    });
  }

  for (const row of SPOOL_ROWS) {
    records.push({
      banditSku: row.id,
      aliases: [row.id, ...row.legacyIds],
      vendorSkus: {
        "american-baling": row.legacyIds[0],
        accent: row.id,
      },
    });
  }

  return records;
}

const ALIAS_RECORDS = buildAliasRecords();
const ALIAS_TO_BANDIT = new Map<string, string>();
const BANDIT_TO_RECORD = new Map<string, AliasRecord>();

for (const record of ALIAS_RECORDS) {
  BANDIT_TO_RECORD.set(record.banditSku.toUpperCase(), record);
  for (const alias of record.aliases) {
    ALIAS_TO_BANDIT.set(compactAlias(alias), record.banditSku);
  }
}

export function isBanditSku(value: string | null | undefined): boolean {
  return Boolean(value && /^BW-[A-Z]{2}-[A-Z0-9]+(?:-[A-Z0-9]+)*$/i.test(value.trim()));
}

export function resolveBanditSku(input: string | null | undefined): string | null {
  if (!input?.trim()) return null;
  const compact = compactAlias(input);
  const direct = ALIAS_TO_BANDIT.get(compact);
  if (direct) return direct;

  const accent = compact.match(/^(\d+(?:\.\d+)?)X(\d+(?:\.\d+)?)X(\d+)$/);
  if (accent) {
    const gauge = Number(accent[1].length === 3 && !accent[1].includes(".") ? `${accent[1].slice(0, 2)}.${accent[1].slice(2)}` : accent[1]);
    const lengthFt = Number(accent[2]);
    const count = Number(accent[3]);
    const match = WIRE_ROWS.find(
      (row) => row.gauge === gauge && row.lengthFt === lengthFt && row.tiesPerBundle === count
    );
    if (match) return match.sku;
  }

  return null;
}

export function canonicalBanditSku(input: string | null | undefined): string | null {
  return resolveBanditSku(input);
}

export function vendorKeyFromName(name: string | null | undefined): VendorSkuKey {
  const value = (name ?? "").trim().toLowerCase();
  if (value.includes("accent")) return "accent";
  return "american-baling";
}

export function getVendorSku(banditSku: string | null | undefined, vendorKey: string | null | undefined): string | null {
  const canonical = resolveBanditSku(banditSku);
  if (!canonical) return null;
  const record = BANDIT_TO_RECORD.get(canonical.toUpperCase());
  if (!record) return canonical;
  const key = vendorKeyFromName(vendorKey) === "accent" || vendorKey === "accent" ? "accent" : "american-baling";
  return record.vendorSkus[key] ?? canonical;
}

export function vendorFacingSkuLabel(
  sku: string | null | undefined,
  vendorName?: string | null
): string {
  const canonical = resolveBanditSku(sku) ?? sku?.trim() ?? "";
  if (!canonical) return "—";
  const vendorSku = getVendorSku(canonical, vendorName);
  if (vendorSku && vendorSku !== canonical) return `${vendorSku} (${canonical})`;
  return canonical;
}

export function publicBanditSku(sku: string | null | undefined): string {
  return resolveBanditSku(sku) ?? sku?.trim() ?? "";
}

export function skuAliasNeedles(banditSku: string): string[] {
  const record = BANDIT_TO_RECORD.get((resolveBanditSku(banditSku) ?? banditSku).toUpperCase());
  return record ? record.aliases.map((alias) => alias.toLowerCase()) : [banditSku.toLowerCase()];
}

export function lookupSkuRecord<T>(
  record: Record<string, T> | null | undefined,
  sku: string | null | undefined
): T | undefined {
  if (!record || !sku) return undefined;
  const canonical = resolveBanditSku(sku) ?? sku;
  if (record[canonical] != null) return record[canonical];
  if (record[sku] != null) return record[sku];
  const upper = sku.toUpperCase();
  if (record[upper] != null) return record[upper];
  for (const [key, value] of Object.entries(record)) {
    if ((resolveBanditSku(key) ?? key) === canonical) return value;
  }
  return undefined;
}

export function listVendorSkuMappings(): Array<{
  banditSku: string;
  vendorKey: VendorSkuKey;
  vendorSku: string;
}> {
  const rows: Array<{ banditSku: string; vendorKey: VendorSkuKey; vendorSku: string }> = [];
  for (const record of ALIAS_RECORDS) {
    for (const vendorKey of ["american-baling", "accent"] as const) {
      const vendorSku = record.vendorSkus[vendorKey];
      if (vendorSku) rows.push({ banditSku: record.banditSku, vendorKey, vendorSku });
    }
  }
  return rows;
}

export const MILL_SKU_PATTERN = /\b\d{3,5}(?:GV|BA|HT)\d{2,3}\b/i;
export const LEGACY_HORIZONTAL_SKU_PATTERN = /\b(?:BOX-1[0-2]-BA-(?:50|100)|(?:HT|BA)-1[0-2]-1800)\b/i;
