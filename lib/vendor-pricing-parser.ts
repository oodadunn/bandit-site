/**
 * Parse vendor price-change emails, CSV sheets, and XLSX workbooks.
 * Server-only. Output is vendor COST, never customer retail.
 */
import { WIRE_CATALOG } from "./wire-catalog";
import { readXlsxTables } from "./xlsx-lite";

export type SkuCostOverride = {
  weightLb?: number;
  fullPalletPriceUsd?: number;
  underPalletPriceUsd?: number;
  bundlesPerGaylord?: number | null;
};

export type ParsedVendorRates = {
  fullPalletPerLb: number | null;
  underPalletPerLb: number | null;
  stumpPerSpool: number | null;
  boxPer100lb: number | null;
  cwtIncrease: number | null;
  effectiveDate: string | null;
  skuOverrides: Record<string, SkuCostOverride>;
  notes: string[];
};

const SKU_SET = new Set(WIRE_CATALOG.map((p) => p.sku.toUpperCase()));

function emptyParsed(): ParsedVendorRates {
  return {
    fullPalletPerLb: null,
    underPalletPerLb: null,
    stumpPerSpool: null,
    boxPer100lb: null,
    cwtIncrease: null,
    effectiveDate: null,
    skuOverrides: {},
    notes: [],
  };
}

function parseMoney(raw: string | undefined | null): number | null {
  if (raw == null) return null;
  const cleaned = String(raw).replace(/[$,]/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}

function roundRate(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function parseEffectiveDate(text: string): string | null {
  const iso = text.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
  if (iso) {
    const y = iso[1];
    const m = iso[2].padStart(2, "0");
    const d = iso[3].padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  const us = text.match(/\b(\d{1,2})[./-](\d{1,2})[./-](20\d{2}|\d{2})\b/);
  if (us) {
    const m = us[1].padStart(2, "0");
    const d = us[2].padStart(2, "0");
    const y = us[3].length === 2 ? `20${us[3]}` : us[3];
    return `${y}-${m}-${d}`;
  }
  const named = text.match(
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(20\d{2})\b/i
  );
  if (named) {
    const months: Record<string, string> = {
      jan: "01",
      january: "01",
      feb: "02",
      february: "02",
      mar: "03",
      march: "03",
      apr: "04",
      april: "04",
      may: "05",
      jun: "06",
      june: "06",
      jul: "07",
      july: "07",
      aug: "08",
      august: "08",
      sep: "09",
      sept: "09",
      september: "09",
      oct: "10",
      october: "10",
      nov: "11",
      november: "11",
      dec: "12",
      december: "12",
    };
    const m = months[named[1].toLowerCase()];
    const d = named[2].padStart(2, "0");
    return `${named[3]}-${m}-${d}`;
  }
  return null;
}

function extractLabeledRate(text: string, labels: RegExp[]): number | null {
  for (const label of labels) {
    const match = text.match(label);
    if (match?.[1]) {
      const n = parseMoney(match[1]);
      if (n != null) return roundRate(n);
    }
  }
  return null;
}

export function parseVendorText(text: string): ParsedVendorRates {
  const parsed = emptyParsed();
  if (!text?.trim()) return parsed;
  const normalized = text.replace(/\u00a0/g, " ");

  parsed.fullPalletPerLb = extractLabeledRate(normalized, [
    /full[\s-]*pallet(?:\s+quantity)?[^$\d]{0,40}\$?\s*(\d+(?:\.\d+)?)\s*\/?\s*(?:lb|pound)/i,
    /(?:price\s*\/\s*lb|price per lb)[^$\d]{0,12}\$?\s*(\d+(?:\.\d+)?)/i,
  ]);
  parsed.underPalletPerLb = extractLabeledRate(normalized, [
    /(?:less[\s-]*than[\s-]*pallet|under[\s-]*pallet|less than pallet)[^$\d]{0,40}\$?\s*(\d+(?:\.\d+)?)\s*\/?\s*(?:lb|pound)/i,
  ]);
  parsed.stumpPerSpool = extractLabeledRate(normalized, [
    /(?:stump|stem|spool|carrier)[^$\d]{0,40}\$?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(?:spool|stem|ea|each))?/i,
  ]);
  parsed.boxPer100lb = extractLabeledRate(normalized, [
    /(?:100[\s-]*lb\s*box|box(?:\s*wire)?)[^$\d]{0,40}\$?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(?:box|100))?/i,
  ]);

  const cwt = normalized.match(/\$?\s*(\d+(?:\.\d+)?)\s*\/\s*cwt\s*(increase|decrease|up|down)?/i)
    || normalized.match(/\$?\s*(\d+(?:\.\d+)?)\s*(?:dollars?)?\s*per\s*cwt/i);
  if (cwt?.[1]) {
    const amount = Number(cwt[1]);
    const down = /decrease|down/i.test(cwt[2] || cwt[0]);
    parsed.cwtIncrease = roundRate((down ? -amount : amount) / 100);
  }

  parsed.effectiveDate = parseEffectiveDate(normalized);
  return parsed;
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function headerIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map(normalizeHeader);
  for (const candidate of candidates) {
    const idx = normalized.findIndex((h) => h === candidate || h.includes(candidate));
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c)) rows.push(row);
      row = [];
      cell = "";
    } else if (ch !== "\r") {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c)) rows.push(row);
  return rows;
}

function looksLikeSku(value: string): boolean {
  return /^[0-9]{3,5}[A-Z]{2}[0-9]{2,4}$/i.test(value.trim());
}

export function parseVendorTable(rows: string[][]): ParsedVendorRates {
  const parsed = emptyParsed();
  if (!rows.length) return parsed;

  const flatText = rows.map((r) => r.join(" ")).join("\n");
  const fromNotes = parseVendorText(flatText);
  Object.assign(parsed, fromNotes);

  let headerRow = -1;
  for (let i = 0; i < rows.length; i++) {
    const joined = rows[i].map(normalizeHeader).join(" | ");
    const hasSkuCol = joined.includes("part") || joined.includes("sku");
    const hasPriceCol = joined.includes("weight") || joined.includes("price") || joined.includes("pallet") || joined.includes("gaylord");
    if (hasSkuCol && hasPriceCol && rows[i].length >= 2) {
      headerRow = i;
      break;
    }
  }

  if (headerRow < 0) {
    for (const row of rows) {
      const sku = row.find((c) => looksLikeSku(c));
      if (sku) {
        parsed.skuOverrides[sku.toUpperCase()] = {};
      }
    }
    return parsed;
  }

  const headers = rows[headerRow];
  const skuIdx = headerIndex(headers, ["part number", "part", "sku", "american baling part"]);
  const weightIdx = headerIndex(headers, ["weight lb", "shipping weight", "weight"]);
  const fullIdx = headerIndex(headers, ["full pallet price usd", "full pallet price", "full pallet", "price per bundle"]);
  const underIdx = headerIndex(headers, ["less than pallet price usd", "less than pallet", "under pallet"]);
  const gaylordIdx = headerIndex(headers, ["bundles per gaylord", "bundles gaylord", "gaylord"]);

  for (let i = headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    const skuRaw = (skuIdx >= 0 ? row[skuIdx] : row.find((c) => looksLikeSku(c))) || "";
    const sku = skuRaw.trim().toUpperCase();
    if (!sku || (!looksLikeSku(sku) && !SKU_SET.has(sku))) continue;
    const override: SkuCostOverride = {};
    const weight = parseMoney(weightIdx >= 0 ? row[weightIdx] : null);
    const full = parseMoney(fullIdx >= 0 ? row[fullIdx] : null);
    const under = parseMoney(underIdx >= 0 ? row[underIdx] : null);
    const gaylord = parseMoney(gaylordIdx >= 0 ? row[gaylordIdx] : null);
    if (weight != null) override.weightLb = weight;
    if (full != null) override.fullPalletPriceUsd = full;
    if (under != null) override.underPalletPriceUsd = under;
    if (gaylord != null) override.bundlesPerGaylord = gaylord;
    parsed.skuOverrides[sku] = override;
  }

  if (parsed.fullPalletPerLb == null || parsed.underPalletPerLb == null) {
    const inferred = inferRatesFromSkuRows(parsed.skuOverrides);
    if (parsed.fullPalletPerLb == null) parsed.fullPalletPerLb = inferred.full;
    if (parsed.underPalletPerLb == null) parsed.underPalletPerLb = inferred.under;
  }

  return parsed;
}

function inferRatesFromSkuRows(overrides: Record<string, SkuCostOverride>): { full: number | null; under: number | null } {
  const fullRates: number[] = [];
  const underRates: number[] = [];
  for (const [sku, row] of Object.entries(overrides)) {
    const catalog = WIRE_CATALOG.find((p) => p.sku === sku);
    const weight = row.weightLb ?? catalog?.weightLb;
    if (!weight) continue;
    if (row.fullPalletPriceUsd != null) fullRates.push(row.fullPalletPriceUsd / weight);
    if (row.underPalletPriceUsd != null) underRates.push(row.underPalletPriceUsd / weight);
  }
  const avg = (vals: number[]) => (vals.length ? roundRate(vals.reduce((a, b) => a + b, 0) / vals.length) : null);
  return { full: avg(fullRates), under: avg(underRates) };
}

export function mergeParsedRates(...parts: ParsedVendorRates[]): ParsedVendorRates {
  const merged = emptyParsed();
  for (const part of parts) {
    if (part.fullPalletPerLb != null) merged.fullPalletPerLb = part.fullPalletPerLb;
    if (part.underPalletPerLb != null) merged.underPalletPerLb = part.underPalletPerLb;
    if (part.stumpPerSpool != null) merged.stumpPerSpool = part.stumpPerSpool;
    if (part.boxPer100lb != null) merged.boxPer100lb = part.boxPer100lb;
    if (part.cwtIncrease != null) merged.cwtIncrease = part.cwtIncrease;
    if (part.effectiveDate) merged.effectiveDate = part.effectiveDate;
    merged.skuOverrides = { ...merged.skuOverrides, ...part.skuOverrides };
    merged.notes.push(...part.notes);
  }
  return merged;
}

export type AttachmentInput = {
  filename?: string;
  contentType?: string;
  contentBase64?: string;
  content?: Buffer;
};

function attachmentBuffer(attachment: AttachmentInput): Buffer | null {
  if (attachment.content) return attachment.content;
  if (attachment.contentBase64) return Buffer.from(attachment.contentBase64, "base64");
  return null;
}

export function parseVendorAttachment(attachment: AttachmentInput): ParsedVendorRates {
  const buf = attachmentBuffer(attachment);
  if (!buf) return emptyParsed();
  const name = (attachment.filename || "").toLowerCase();
  const type = (attachment.contentType || "").toLowerCase();

  if (name.endsWith(".csv") || type.includes("csv") || type === "text/plain") {
    return parseVendorTable(parseCsv(buf.toString("utf8")));
  }
  if (name.endsWith(".xlsx") || type.includes("spreadsheet") || type.includes("excel")) {
    const tables = readXlsxTables(buf);
    return mergeParsedRates(...tables.map((t) => parseVendorTable(t.rows)));
  }
  if (name.endsWith(".txt") || type.startsWith("text/")) {
    return parseVendorText(buf.toString("utf8"));
  }
  // Best-effort: treat unknown text-like payloads as CSV/text.
  const asText = buf.toString("utf8");
  if (asText.includes(",") && asText.includes("\n")) return parseVendorTable(parseCsv(asText));
  return parseVendorText(asText);
}

export function parseVendorSubmission(input: {
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
}): ParsedVendorRates {
  const parts: ParsedVendorRates[] = [];
  if (input.subject) parts.push(parseVendorText(input.subject));
  if (input.text) parts.push(parseVendorText(input.text));
  if (input.text && /part[_\s-]*number|sku/i.test(input.text) && input.text.includes(",")) {
    parts.push(parseVendorTable(parseCsv(input.text)));
  }
  for (const attachment of input.attachments ?? []) {
    parts.push(parseVendorAttachment(attachment));
  }
  return mergeParsedRates(...parts);
}
