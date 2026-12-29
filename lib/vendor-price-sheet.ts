/**
 * Generic vendor wire price-sheet parser and normalizer.
 * Server-only. Output is vendor COST, never customer retail.
 *
 * Supports multi-tab XLSX and CSV files, ABP formula sheets, and
 * alternate layouts such as Accent Wire's Material / Price / unit grid.
 * Missing weights, finish, and freight terms are flagged — never guessed.
 */
import { BOX_WIRE, getBoxWire, getWireSku, WIRE_CATALOG } from "@/lib/wire-catalog";
import { lookupSkuRecord, resolveBanditSku } from "@/lib/bandit-sku";
import { DEFAULT_MARGIN, retailFromCost } from "@/lib/vendor-pricing-math";
import { parseEffectiveDate } from "@/lib/vendor-price-dates";
import { parseCsv } from "@/lib/csv-parse";
import { readXlsxTables, type SheetTable } from "@/lib/xlsx-lite";
import type { PublishedRetailSnapshot } from "@/lib/pricing";
import { getFallbackRetailSnapshot } from "@/lib/pricing";

export const PRICE_UNITS = ["/bndl", "/box", "/lb", "/cwt", "/pallet", "/spool"] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];

export const PRODUCT_TYPES = ["single_loop_bale_tie", "box_wire", "stand_wire", "auto_tie", "other"] as const;
export type ProductType = (typeof PRODUCT_TYPES)[number];

export const FINISHES = ["galvanized", "black_annealed", "bright", "high_tensile", "unknown"] as const;
export type Finish = (typeof FINISHES)[number];

export const QUANTITY_TIERS = ["full_pallet", "under_pallet", "box", "any"] as const;
export type QuantityTier = (typeof QUANTITY_TIERS)[number];

export const COLUMN_ROLES = [
  "vendor_code",
  "description",
  "price",
  "unit",
  "weight_lb",
  "finish",
  "gauge",
  "length_ft",
  "pieces_per_bundle",
  "bundles_per_pallet",
  "catalog_sku",
  "full_pallet_price",
  "under_pallet_price",
  "ignore",
] as const;
export type ColumnRole = (typeof COLUMN_ROLES)[number];

export type SheetColumnMapping = {
  sheetName: string;
  headerRow: number;
  columns: Record<string, ColumnRole>;
};

export type VendorPriceMapping = {
  sheets: SheetColumnMapping[];
  defaultUnit?: PriceUnit | null;
};

export type PriceWarning = {
  code: string;
  message: string;
  severity: "warning" | "error";
};

export type SuggestedWireCode = {
  gauge: number;
  lengthFt: number;
  piecesPerBundle: number;
  source: string;
};

export type NormalizedVendorPriceRow = {
  id: string;
  sheetName: string;
  rowIndex: number;
  vendorCode: string | null;
  rawDescription: string | null;
  catalogSku: string | null;
  catalogSkuSuggested: string | null;
  productType: ProductType;
  finish: Finish;
  gauge: number | null;
  lengthFt: number | null;
  piecesPerBundle: number | null;
  weightLb: number | null;
  weightSource: "sheet" | "description" | "admin" | "catalog_confirmed" | null;
  bundlesPerPallet: number | null;
  originalPrice: number;
  originalUnit: PriceUnit;
  quantityTier: QuantityTier;
  normalizedPricePerLb: number | null;
  freightTerms: string | null;
  moq: string | null;
  warnings: PriceWarning[];
  suggestedFields: Record<string, unknown>;
  retailPreview: {
    margin: number;
    impliedRetail: number;
    impliedRetailPerLb: number | null;
    currentRetail: number | null;
    currentRetailLabel: string | null;
  };
};

export type DetectedSheet = {
  name: string;
  rowCount: number;
  headerRow: number;
  headers: string[];
  sampleRows: string[][];
  footnotes: string[];
  summaryNotes: string[];
};

export type GenericPriceSheetParse = {
  filename: string | null;
  sheets: DetectedSheet[];
  mapping: VendorPriceMapping;
  rows: NormalizedVendorPriceRow[];
  footnotes: string[];
  freightTerms: string | null;
  effectiveDate: string | null;
  layout: "abp" | "generic" | "unknown";
  warnings: PriceWarning[];
};

export type ParsePriceSheetInput = {
  filename?: string | null;
  content?: Buffer;
  contentBase64?: string;
  csvText?: string;
  mapping?: VendorPriceMapping | null;
  catalogWeightConfirmed?: Record<string, boolean>;
  retailSnapshot?: PublishedRetailSnapshot;
};

function roundMoney(n: number, digits = 6): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function parseMoney(raw: string | undefined | null): number | null {
  if (raw == null) return null;
  const cleaned = String(raw).replace(/[$,]/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function cell(row: string[], idx: number): string {
  return (row[idx] ?? "").trim();
}

function colLetter(index: number): string {
  let n = index + 1;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function parsePriceUnit(raw: string | null | undefined): PriceUnit | null {
  if (!raw) return null;
  const text = raw.toLowerCase().replace(/\s+/g, "");
  if (/\/?(bndl|bundle|bdl)\b/.test(text) || text === "bndl" || text === "bundle") return "/bndl";
  if (/\/?(box|bx)\b/.test(text) || text === "box") return "/box";
  if (/\/?(cwt|hundredweight)\b/.test(text) || text === "cwt") return "/cwt";
  if (/\/?(pallet|plt|gaylord)\b/.test(text) || text === "pallet") return "/pallet";
  if (/\/?(spool|stem)\b/.test(text) || text === "spool") return "/spool";
  if (/\/?(lb|lbs|pound|pounds|#)\b/.test(text) || text === "lb") return "/lb";
  return null;
}

export function parseWireCode(raw: string | null | undefined): SuggestedWireCode | null {
  if (!raw) return null;
  const match = raw.trim().match(/^(\d{1,2}(?:\.\d+)?)\s*[x×]\s*(\d{1,2}(?:\.\d+)?)\s*[x×]\s*(\d{1,4})$/i);
  if (!match) return null;
  const gauge = Number(match[1]);
  const lengthFt = Number(match[2]);
  const piecesPerBundle = Number(match[3]);
  if (![gauge, lengthFt, piecesPerBundle].every((n) => Number.isFinite(n) && n > 0)) return null;
  return { gauge, lengthFt, piecesPerBundle, source: raw.trim() };
}

export function parseFinish(text: string | null | undefined): Finish {
  if (!text) return "unknown";
  if (/\bblack[\s-]*annealed\b|\bannealed\b|\bba\b/i.test(text)) return "black_annealed";
  if (/\bbright\b/i.test(text)) return "bright";
  if (/\bgalvanized\b|\bgalv(?:anised)?\b|\bgv\b/i.test(text)) return "galvanized";
  if (/\bhigh[\s-]*tensile\b|\bxht\b|\bht\b/i.test(text)) return "high_tensile";
  return "unknown";
}

export function parseProductType(text: string | null | undefined, unit?: PriceUnit | null): ProductType {
  const value = text || "";
  if (/\bbox\s*wire\b|\b\d+\s*#?\s*box\b/i.test(value) || unit === "/box") return "box_wire";
  if (/\b(stump|stand|spool|carrier)\b/i.test(value) || unit === "/spool") return "stand_wire";
  if (/\bauto[\s-]*tie\b/i.test(value)) return "auto_tie";
  if (/\b(slbt|single[\s-]*loop|bale[\s-]*tie)\b/i.test(value) || parseWireCode(value) || unit === "/bndl") {
    return "single_loop_bale_tie";
  }
  if (/\bxht\b/i.test(value) || unit === "/cwt") return "other";
  return "other";
}

export function parseWeightFromText(text: string | null | undefined): number | null {
  if (!text) return null;
  const hash = text.match(/\b(\d+(?:\.\d+)?)\s*#/);
  if (hash) return Number(hash[1]);
  const lb = text.match(/\b(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?)\b/i);
  if (lb) return Number(lb[1]);
  return null;
}

export function normalizePricePerLb(input: {
  price: number;
  unit: PriceUnit;
  weightLb: number | null;
  bundlesPerPallet: number | null;
}): number | null {
  if (!Number.isFinite(input.price)) return null;
  if (input.unit === "/lb") return roundMoney(input.price, 6);
  if (input.unit === "/cwt") return roundMoney(input.price / 100, 6);
  if (input.weightLb == null || input.weightLb <= 0) return null;
  if (input.unit === "/bndl" || input.unit === "/box" || input.unit === "/spool") {
    return roundMoney(input.price / input.weightLb, 6);
  }
  if (input.unit === "/pallet") {
    if (input.bundlesPerPallet == null || input.bundlesPerPallet <= 0) return null;
    return roundMoney(input.price / (input.weightLb * input.bundlesPerPallet), 6);
  }
  return null;
}

export function suggestCatalogSku(input: {
  catalogSku?: string | null;
  vendorCode?: string | null;
  gauge?: number | null;
  lengthFt?: number | null;
  piecesPerBundle?: number | null;
  productType?: ProductType;
  weightLb?: number | null;
}): string | null {
  if (input.catalogSku && getWireSku(input.catalogSku)) return resolveBanditSku(input.catalogSku) ?? input.catalogSku.toUpperCase();
  if (input.vendorCode && getWireSku(input.vendorCode)) return resolveBanditSku(input.vendorCode) ?? input.vendorCode.toUpperCase();
  if (input.productType === "box_wire") {
    const box = BOX_WIRE.find(
      (item) => item.weightLb === input.weightLb && (input.gauge == null || item.gauge === input.gauge)
    );
    return box?.id ?? BOX_WIRE.find((item) => item.weightLb === input.weightLb)?.id ?? null;
  }
  if (input.gauge == null || input.lengthFt == null || input.piecesPerBundle == null) return null;
  const match = WIRE_CATALOG.find(
    (product) =>
      product.gauge === input.gauge &&
      product.lengthFt === input.lengthFt &&
      product.tiesPerBundle === input.piecesPerBundle
  );
  return match?.sku ?? null;
}

function looksLikeAbpSku(value: string): boolean {
  const trimmed = value.trim();
  return /^[0-9]{3,5}[A-Z]{2}[0-9]{2,4}$/i.test(trimmed) || /^BW-[A-Z]{2}-[A-Z0-9-]+$/i.test(trimmed);
}

function isFootnoteRow(row: string[]): boolean {
  const filled = row.map((c) => c.trim()).filter(Boolean);
  if (!filled.length) return false;
  const joined = filled.join(" ");
  if (parseMoney(filled.find((c) => parseMoney(c) != null) || "") != null && filled.length <= 3) return false;
  return (
    filled.length === 1 &&
    joined.length >= 18 &&
    /freight|pallet|pricing|plus|quantity|note|fob|effective|minimum|moq/i.test(joined)
  );
}

function extractFreightTerms(texts: string[]): string | null {
  const hit = texts.find((text) => /freight|fob|plus freight/i.test(text));
  return hit?.trim() || null;
}

function headerScore(row: string[]): number {
  const joined = row.map(normalizeHeader).join(" | ");
  let score = 0;
  if (/\b(material|sku|part|item|product|code|description)\b/.test(joined)) score += 2;
  if (/\b(price|cost|rate)\b/.test(joined)) score += 2;
  if (/\b(weight|unit|gauge|finish|bundle|pallet)\b/.test(joined)) score += 1;
  if (row.filter((c) => c.trim()).length >= 2) score += 1;
  return score;
}

function detectHeaderRow(rows: string[][]): number {
  let best = -1;
  let bestScore = 0;
  const limit = Math.min(rows.length, 20);
  for (let i = 0; i < limit; i++) {
    const score = headerScore(rows[i] || []);
    if (score > bestScore) {
      bestScore = score;
      best = i;
    }
  }
  return bestScore >= 3 ? best : -1;
}

function inferRole(header: string, samples: string[]): ColumnRole {
  const h = normalizeHeader(header);
  if (!h) {
    if (samples.some((s) => parsePriceUnit(s))) return "unit";
    if (samples.filter((s) => parseMoney(s) != null).length >= Math.max(1, samples.length / 2)) return "price";
    return "ignore";
  }
  if (/(^| )(part number|part|sku|material|item|product code|vendor code|code)( |$)/.test(h) || h === "material") {
    return "vendor_code";
  }
  if (/(description|generic|desc)/.test(h)) return "description";
  if (/(full pallet)/.test(h)) return "full_pallet_price";
  if (/(less than pallet|under pallet|price per bundle)/.test(h)) return "under_pallet_price";
  if (/(price|cost|rate)/.test(h) && !/per lb|\/ lb/.test(h)) return "price";
  if (/(^| )(unit|uom|per)( |$)/.test(h)) return "unit";
  if (/(weight)/.test(h)) return "weight_lb";
  if (/(finish|galv|coating)/.test(h) || h === "type") return "finish";
  if (/(gauge|ga)/.test(h)) return "gauge";
  if (/(length)/.test(h)) return "length_ft";
  if (/(pcs|pieces|ties per|count)/.test(h)) return "pieces_per_bundle";
  if (/(gaylord|bundles per|pallet count)/.test(h)) return "bundles_per_pallet";
  if (samples.some((s) => parsePriceUnit(s))) return "unit";
  return "ignore";
}

function detectColumns(rows: string[][], headerRow: number): Record<string, ColumnRole> {
  const headers = rows[headerRow] || [];
  const width = Math.max(headers.length, ...rows.slice(headerRow + 1, headerRow + 8).map((r) => r.length), 0);
  const columns: Record<string, ColumnRole> = {};
  for (let i = 0; i < width; i++) {
    const samples = rows
      .slice(headerRow + 1, headerRow + 12)
      .map((row) => cell(row, i))
      .filter(Boolean);
    columns[String(i)] = inferRole(headers[i] || "", samples);
  }
  const roles = Object.values(columns);
  if (!roles.includes("price") && !roles.includes("under_pallet_price") && !roles.includes("full_pallet_price")) {
    const numericIdx = Object.keys(columns).find((key) => {
      const idx = Number(key);
      const samples = rows.slice(headerRow + 1, headerRow + 12).map((row) => cell(row, idx));
      return samples.filter((s) => parseMoney(s) != null).length >= 2;
    });
    if (numericIdx) columns[numericIdx] = "price";
  }
  if (!roles.includes("vendor_code") && !roles.includes("catalog_sku")) {
    const codeIdx = Object.keys(columns).find((key) => {
      const idx = Number(key);
      const samples = rows.slice(headerRow + 1, headerRow + 12).map((row) => cell(row, idx));
      return samples.some((s) => parseWireCode(s) || looksLikeAbpSku(s) || /box wire|xht/i.test(s));
    });
    if (codeIdx) columns[codeIdx] = "vendor_code";
  }
  return columns;
}

function detectAbpLayout(rows: string[][]): boolean {
  const flat = rows.map((r) => r.join(" ")).join("\n");
  const hasSkuHeader = rows.some((row) => {
    const joined = row.map(normalizeHeader).join(" ");
    return (joined.includes("part") || joined.includes("sku")) && (joined.includes("weight") || joined.includes("price") || joined.includes("bundle"));
  });
  const hasAbpSku = rows.some((row) => row.some((c) => looksLikeAbpSku(c)));
  return hasSkuHeader && (hasAbpSku || /american baling|full pallet quantity|less than pallet/i.test(flat));
}

function collectSummaryNotes(rows: string[][]): string[] {
  const notes: string[] = [];
  for (const row of rows) {
    for (const value of row) {
      const text = value.trim();
      if (!text) continue;
      if (/full[\s-]*pallet|less[\s-]*than[\s-]*pallet|under[\s-]*pallet|price\s*\/\s*lb|box wire|quoted as needed|plus freight/i.test(text)) {
        notes.push(text);
      }
    }
  }
  return Array.from(new Set(notes));
}

function collectFootnotes(rows: string[][], headerRow: number): string[] {
  const notes: string[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (i === headerRow) continue;
    if (isFootnoteRow(rows[i] || [])) notes.push(rows[i].map((c) => c.trim()).filter(Boolean).join(" "));
  }
  return notes;
}

function readWorkbook(input: ParsePriceSheetInput): SheetTable[] {
  if (input.csvText) return [{ name: "CSV", rows: parseCsv(input.csvText) }];
  const buf = input.content ?? (input.contentBase64 ? Buffer.from(input.contentBase64, "base64") : null);
  if (!buf) return [];
  const name = (input.filename || "").toLowerCase();
  if (name.endsWith(".csv") || (!name.endsWith(".xlsx") && !name.endsWith(".xls") && buf.toString("utf8").includes(",") && buf.toString("utf8").includes("\n"))) {
    return [{ name: "CSV", rows: parseCsv(buf.toString("utf8")) }];
  }
  return readXlsxTables(buf);
}

function columnIndex(mapping: SheetColumnMapping, role: ColumnRole): number {
  const found = Object.entries(mapping.columns).find(([, value]) => value === role);
  return found ? Number(found[0]) : -1;
}

function currentRetailForSku(sku: string | null, snapshot: PublishedRetailSnapshot): { amount: number | null; label: string | null } {
  if (!sku) return { amount: null, label: null };
  const product = getWireSku(sku);
  if (!product) {
    if ((sku.startsWith("BOX-") || sku.startsWith("BW-BX-") || getBoxWire(sku)) && snapshot.boxRetailPer100lb != null) {
      return { amount: snapshot.boxRetailPer100lb, label: "Current box retail" };
    }
    return { amount: null, label: null };
  }
  const override = lookupSkuRecord(snapshot.skuOverrides, product.sku);
  const cents = override?.underPalletUnitCents;
  if (cents != null) return { amount: cents / 100, label: "Current bundle retail" };
  const amount = Math.round(product.weightLb * snapshot.underPalletRetailPerLb * 100) / 100;
  return { amount, label: "Current bundle retail" };
}

function retailPreviewForRow(
  row: Omit<NormalizedVendorPriceRow, "retailPreview" | "id" | "warnings">,
  snapshot: PublishedRetailSnapshot
): NormalizedVendorPriceRow["retailPreview"] {
  const impliedRetail = roundMoney(retailFromCost(row.originalPrice, DEFAULT_MARGIN), 4);
  const impliedRetailPerLb =
    row.normalizedPricePerLb != null ? roundMoney(retailFromCost(row.normalizedPricePerLb, DEFAULT_MARGIN), 6) : null;
  const current = currentRetailForSku(row.catalogSku || row.catalogSkuSuggested, snapshot);
  return {
    margin: DEFAULT_MARGIN,
    impliedRetail,
    impliedRetailPerLb,
    currentRetail: current.amount,
    currentRetailLabel: current.label,
  };
}

function warningsForRow(row: Omit<NormalizedVendorPriceRow, "warnings" | "retailPreview" | "id">): PriceWarning[] {
  const warnings: PriceWarning[] = [];
  if (row.weightLb == null && row.originalUnit !== "/lb" && row.originalUnit !== "/cwt") {
    warnings.push({
      code: "missing_weight",
      message: "Bundle weight is missing, so $/lb cannot be computed.",
      severity: "warning",
    });
  }
  if (row.finish === "unknown") {
    warnings.push({
      code: "missing_finish",
      message: "Finish / galvanizing is not on the sheet.",
      severity: "warning",
    });
  }
  if (!row.freightTerms) {
    warnings.push({
      code: "missing_freight",
      message: "Freight terms were not found on this row.",
      severity: "warning",
    });
  }
  if (row.suggestedFields.wireCode) {
    warnings.push({
      code: "wire_code_suggestion",
      message: `Code ${row.vendorCode} looks like gauge × length × pieces. Confirm before treating it as a spec.`,
      severity: "warning",
    });
  }
  if (row.catalogSkuSuggested && !row.catalogSku) {
    warnings.push({
      code: "catalog_sku_suggested",
      message: `Suggested catalog SKU ${row.catalogSkuSuggested}. Link it only after confirming the match.`,
      severity: "warning",
    });
  }
  if (row.normalizedPricePerLb == null) {
    warnings.push({
      code: "unnormalized",
      message: "Price per lb is unknown until weight and unit are confirmed.",
      severity: "warning",
    });
  }
  return warnings;
}

function applyConfirmedCatalogWeight(
  row: Omit<NormalizedVendorPriceRow, "warnings" | "retailPreview" | "id" | "normalizedPricePerLb">,
  confirmed: Record<string, boolean> | undefined
): { weightLb: number | null; weightSource: NormalizedVendorPriceRow["weightSource"] } {
  if (row.weightLb != null) return { weightLb: row.weightLb, weightSource: row.weightSource };
  const sku = row.catalogSku;
  if (sku && confirmed?.[sku]) {
    const product = getWireSku(sku);
    if (product) return { weightLb: product.weightLb, weightSource: "catalog_confirmed" };
  }
  return { weightLb: row.weightLb, weightSource: row.weightSource };
}

function parseSheetRows(
  table: SheetTable,
  mapping: SheetColumnMapping,
  freightTerms: string | null,
  confirmed: Record<string, boolean> | undefined,
  snapshot: PublishedRetailSnapshot
): NormalizedVendorPriceRow[] {
  const rows: NormalizedVendorPriceRow[] = [];
  const codeIdx = columnIndex(mapping, "vendor_code");
  const descIdx = columnIndex(mapping, "description");
  const priceIdx = columnIndex(mapping, "price");
  const unitIdx = columnIndex(mapping, "unit");
  const weightIdx = columnIndex(mapping, "weight_lb");
  const finishIdx = columnIndex(mapping, "finish");
  const gaugeIdx = columnIndex(mapping, "gauge");
  const lengthIdx = columnIndex(mapping, "length_ft");
  const pcsIdx = columnIndex(mapping, "pieces_per_bundle");
  const palletIdx = columnIndex(mapping, "bundles_per_pallet");
  const skuIdx = columnIndex(mapping, "catalog_sku");
  const underIdx = columnIndex(mapping, "under_pallet_price");
  const fullIdx = columnIndex(mapping, "full_pallet_price");

  for (let i = mapping.headerRow + 1; i < table.rows.length; i++) {
    const raw = table.rows[i] || [];
    if (!raw.some((c) => c.trim())) continue;
    if (headerScore(raw) >= 3) continue;
    if (isFootnoteRow(raw)) continue;

    const vendorCode = (codeIdx >= 0 ? cell(raw, codeIdx) : "") || null;
    const description = (descIdx >= 0 ? cell(raw, descIdx) : "") || vendorCode;
    const unitFromCol = unitIdx >= 0 ? parsePriceUnit(cell(raw, unitIdx)) : null;
    const unitFromPrice = priceIdx >= 0 ? parsePriceUnit(cell(raw, priceIdx)) : null;
    const originalUnit = unitFromCol || unitFromPrice || (underIdx >= 0 || fullIdx >= 0 ? "/bndl" : null);
    const price =
      parseMoney(priceIdx >= 0 ? cell(raw, priceIdx) : null) ??
      parseMoney(underIdx >= 0 ? cell(raw, underIdx) : null) ??
      parseMoney(fullIdx >= 0 ? cell(raw, fullIdx) : null);
    if (price == null || !originalUnit) continue;
    if (!vendorCode && !description) continue;

    const wire = parseWireCode(vendorCode || description || "");
    const finishText = finishIdx >= 0 ? cell(raw, finishIdx) : `${vendorCode || ""} ${description || ""}`;
    const finish = parseFinish(finishText);
    const productType = parseProductType(`${vendorCode || ""} ${description || ""}`, originalUnit);
    const sheetWeight = parseMoney(weightIdx >= 0 ? cell(raw, weightIdx) : null);
    const describedWeight = sheetWeight == null ? parseWeightFromText(`${vendorCode || ""} ${description || ""}`) : null;
    const gauge = parseMoney(gaugeIdx >= 0 ? cell(raw, gaugeIdx) : null) ?? wire?.gauge ?? null;
    const lengthFt = parseMoney(lengthIdx >= 0 ? cell(raw, lengthIdx) : null) ?? wire?.lengthFt ?? null;
    const pieces = parseMoney(pcsIdx >= 0 ? cell(raw, pcsIdx) : null) ?? wire?.piecesPerBundle ?? null;
    const gaylordRaw = palletIdx >= 0 ? cell(raw, palletIdx) : "";
    const bundlesPerPallet = /straight\s*bundle/i.test(gaylordRaw) ? null : parseMoney(gaylordRaw);
    const explicitSku = (skuIdx >= 0 ? cell(raw, skuIdx) : "") || (vendorCode && looksLikeAbpSku(vendorCode) ? vendorCode.toUpperCase() : "");
    const catalogSku = explicitSku && (getWireSku(explicitSku) || getBoxWire(explicitSku) || explicitSku.startsWith("BOX-") || explicitSku.startsWith("BW-BX-"))
      ? (resolveBanditSku(explicitSku) ?? explicitSku.toUpperCase())
      : null;
    const suggested = suggestCatalogSku({
      catalogSku,
      vendorCode,
      gauge,
      lengthFt,
      piecesPerBundle: pieces != null ? Number(pieces) : null,
      productType,
      weightLb: sheetWeight ?? describedWeight,
    });

    const quantityTier: QuantityTier =
      originalUnit === "/box" ? "box" : fullIdx >= 0 && underIdx < 0 && priceIdx < 0 ? "full_pallet" : underIdx >= 0 ? "under_pallet" : "any";

    const base = {
      sheetName: table.name,
      rowIndex: i,
      vendorCode,
      rawDescription: description,
      catalogSku,
      catalogSkuSuggested: catalogSku ? null : suggested,
      productType,
      finish: finish === "unknown" && catalogSku && getWireSku(catalogSku)?.finish === "Galvanized" ? "unknown" : finish,
      gauge,
      lengthFt,
      piecesPerBundle: pieces != null ? Number(pieces) : null,
      weightLb: sheetWeight ?? describedWeight,
      weightSource: (sheetWeight != null ? "sheet" : describedWeight != null ? "description" : null) as NormalizedVendorPriceRow["weightSource"],
      bundlesPerPallet: bundlesPerPallet != null ? Number(bundlesPerPallet) : null,
      originalPrice: roundMoney(price, 6),
      originalUnit,
      quantityTier,
      freightTerms,
      moq: null,
      suggestedFields: {
        ...(wire ? { wireCode: wire } : {}),
        ...(suggested && !catalogSku ? { catalogSku: suggested } : {}),
        ...(describedWeight != null ? { weightFromDescription: describedWeight } : {}),
      },
    };
    const confirmedWeight = applyConfirmedCatalogWeight(base, confirmed);
    const normalizedPricePerLb = normalizePricePerLb({
      price: base.originalPrice,
      unit: base.originalUnit,
      weightLb: confirmedWeight.weightLb,
      bundlesPerPallet: base.bundlesPerPallet,
    });
    const withWeight = {
      ...base,
      weightLb: confirmedWeight.weightLb,
      weightSource: confirmedWeight.weightSource,
      normalizedPricePerLb,
    };
    const warnings = warningsForRow(withWeight);
    const retailPreview = retailPreviewForRow(withWeight, snapshot);
    rows.push({
      ...withWeight,
      id: `${table.name}:${i}`,
      warnings,
      retailPreview,
    });

    if (fullIdx >= 0 && underIdx >= 0) {
      const fullPrice = parseMoney(cell(raw, fullIdx));
      if (fullPrice != null && fullPrice !== price) {
        const fullRow = {
          ...withWeight,
          originalPrice: roundMoney(fullPrice, 6),
          quantityTier: "full_pallet" as QuantityTier,
          normalizedPricePerLb: normalizePricePerLb({
            price: fullPrice,
            unit: withWeight.originalUnit,
            weightLb: withWeight.weightLb,
            bundlesPerPallet: withWeight.bundlesPerPallet,
          }),
        };
        rows.push({
          ...fullRow,
          id: `${table.name}:${i}:full`,
          warnings: warningsForRow(fullRow),
          retailPreview: retailPreviewForRow(fullRow, snapshot),
        });
      }
    }
  }
  return rows;
}

function mappingForSheet(table: SheetTable, saved?: VendorPriceMapping | null): SheetColumnMapping {
  const existing = saved?.sheets.find((sheet) => sheet.sheetName === table.name);
  if (existing) return existing;
  const headerRow = detectHeaderRow(table.rows);
  const resolvedHeader = headerRow >= 0 ? headerRow : 0;
  return {
    sheetName: table.name,
    headerRow: resolvedHeader,
    columns: detectColumns(table.rows, resolvedHeader),
  };
}

export function detectPriceSheetMapping(tables: SheetTable[], saved?: VendorPriceMapping | null): VendorPriceMapping {
  return {
    sheets: tables.map((table) => mappingForSheet(table, saved)),
    defaultUnit: saved?.defaultUnit ?? null,
  };
}

export function parseGenericPriceSheet(input: ParsePriceSheetInput): GenericPriceSheetParse {
  const tables = readWorkbook(input);
  const snapshot = input.retailSnapshot ?? getFallbackRetailSnapshot();
  const mapping = detectPriceSheetMapping(tables, input.mapping);
  const sheets: DetectedSheet[] = [];
  const allRows: NormalizedVendorPriceRow[] = [];
  const footnotes: string[] = [];
  const warnings: PriceWarning[] = [];
  let layout: GenericPriceSheetParse["layout"] = "unknown";
  let effectiveDate: string | null = parseEffectiveDate(input.filename || "");

  for (const table of tables) {
    const sheetMapping = mapping.sheets.find((sheet) => sheet.sheetName === table.name)!;
    const sheetFootnotes = collectFootnotes(table.rows, sheetMapping.headerRow);
    const summaryNotes = collectSummaryNotes(table.rows);
    const freightTerms = extractFreightTerms([...sheetFootnotes, ...summaryNotes]);
    if (detectAbpLayout(table.rows)) layout = "abp";
    else if (layout === "unknown") layout = "generic";
    if (!effectiveDate) effectiveDate = parseEffectiveDate(table.name) || parseEffectiveDate(table.rows.flat().join(" "));
    const headerCells = table.rows[sheetMapping.headerRow] || [];
    sheets.push({
      name: table.name,
      rowCount: table.rows.length,
      headerRow: sheetMapping.headerRow,
      headers: headerCells.map((value, idx) => value || `Column ${colLetter(idx)}`),
      sampleRows: table.rows.slice(sheetMapping.headerRow + 1, sheetMapping.headerRow + 6),
      footnotes: sheetFootnotes,
      summaryNotes,
    });
    footnotes.push(...sheetFootnotes);
    allRows.push(...parseSheetRows(table, sheetMapping, freightTerms, input.catalogWeightConfirmed, snapshot));
  }

  if (!allRows.length) {
    warnings.push({
      code: "zero_rows",
      message: "No priced rows were found. Check the column mapping.",
      severity: "error",
    });
  }
  const missingWeight = allRows.filter((row) => row.warnings.some((w) => w.code === "missing_weight")).length;
  if (missingWeight) {
    warnings.push({
      code: "missing_weight",
      message: `${missingWeight} row${missingWeight === 1 ? "" : "s"} missing bundle weight.`,
      severity: "warning",
    });
  }

  return {
    filename: input.filename ?? null,
    sheets,
    mapping,
    rows: allRows,
    footnotes: Array.from(new Set(footnotes)),
    freightTerms: extractFreightTerms(footnotes),
    effectiveDate,
    layout,
    warnings,
  };
}

export function applyReviewedRows(
  parsed: GenericPriceSheetParse,
  reviewed: Array<Partial<NormalizedVendorPriceRow> & { id: string }>,
  snapshot: PublishedRetailSnapshot = getFallbackRetailSnapshot()
): NormalizedVendorPriceRow[] {
  return parsed.rows.map((row) => {
    const patch = reviewed.find((item) => item.id === row.id);
    if (!patch) return row;
    const next = {
      ...row,
      ...patch,
      warnings: row.warnings,
      retailPreview: row.retailPreview,
      suggestedFields: { ...row.suggestedFields, ...(patch.suggestedFields || {}) },
    };
    if (patch.catalogSku && patch.weightLb == null && patch.suggestedFields?.confirmCatalogWeight) {
      const product = getWireSku(patch.catalogSku);
      if (product) {
        next.weightLb = product.weightLb;
        next.weightSource = "catalog_confirmed";
      }
    }
    next.normalizedPricePerLb = normalizePricePerLb({
      price: next.originalPrice,
      unit: next.originalUnit,
      weightLb: next.weightLb,
      bundlesPerPallet: next.bundlesPerPallet,
    });
    const { warnings: _w, retailPreview: _r, id: _i, ...rest } = next;
    next.warnings = warningsForRow(rest);
    next.retailPreview = retailPreviewForRow(rest, snapshot);
    return next;
  });
}

export function specMatchKey(row: {
  productType: ProductType | string;
  finish: Finish | string;
  gauge: number | null;
  lengthFt: number | null;
  piecesPerBundle: number | null;
  catalogSku?: string | null;
}): string {
  if (row.catalogSku) return `sku:${row.catalogSku}`;
  return [row.productType, row.finish, row.gauge ?? "?", row.lengthFt ?? "?", row.piecesPerBundle ?? "?"].join("|");
}

