/**
 * Parse vendor price-change emails, CSV sheets, and XLSX workbooks.
 * Server-only. Output is vendor COST, never customer retail.
 */
import { looksLikeRawMime, parseInboundMime } from "./inbound-mime";
import { WIRE_CATALOG } from "./wire-catalog";
import { resolveBanditSku } from "./bandit-sku";
import { parseGenericPriceSheet } from "./vendor-price-sheet";
import { parseCsv as parseCsvShared } from "./csv-parse";
import { parseEffectiveDate as parseEffectiveDateShared } from "./vendor-price-dates";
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
  genericRows?: unknown[];
  layout?: "abp" | "generic" | "unknown";
};

export type ParsedVendorUnit = {
  parsed: ParsedVendorRates;
  sourceFilename: string | null;
  spreadsheet: boolean;
  parseError: string | null;
};

const SKU_SET = new Set(WIRE_CATALOG.map((p) => p.sku.toUpperCase()));

function catalogSkuKey(raw: string): string {
  return resolveBanditSku(raw) ?? raw.trim().toUpperCase();
}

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
    genericRows: [],
    layout: "unknown",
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

function roundMoney(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export function parseEffectiveDate(text: string): string | null {
  return parseEffectiveDateShared(text);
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

function extractBoxCost(text: string): number | null {
  const labeled = extractLabeledRate(text, [
    /\$\s*(\d+(?:\.\d+)?)\s*\/\s*box\b/i,
    /\bbox(?:\s*wire)?\b[^$\n]{0,48}\$\s*(\d+(?:\.\d+)?)\s*(?:\/\s*box)?/i,
    /(?:100[\s-]*lb\s*box)[^$\n]{0,24}\$\s*(\d+(?:\.\d+)?)/i,
  ]);
  if (labeled == null) return null;
  if (labeled === 100 && /\$\s*\d+(?:\.\d+)?\s*\/\s*box/i.test(text) === false && /\(\s*100\s*lb\s*\)/i.test(text)) {
    return null;
  }
  return labeled;
}

function extractSpoolCost(text: string): number | null {
  if (/quoted as needed/i.test(text) && /spool|stump|stem|avg weight/i.test(text)) {
    const priced = text.match(/(?:stump|stem|spool|carrier)[^$\n]{0,40}\$\s*(\d+(?:\.\d+)?)/i);
    if (!priced) return null;
  }
  if (/avg\s*weight\s*#?\s*\d+/i.test(text) && !/(?:stump|stem|spool)[^$\n]{0,40}\$\s*\d+/i.test(text)) {
    return null;
  }
  return extractLabeledRate(text, [
    /(?:stump|stem|spool|carrier)[^$\n]{0,40}\$\s*(\d+(?:\.\d+)?)\s*(?:\/\s*(?:spool|stem|ea|each))?/i,
  ]);
}

export function parseVendorText(text: string): ParsedVendorRates {
  const parsed = emptyParsed();
  if (!text?.trim()) return parsed;
  if (looksLikeRawMime(text)) return parsed;
  const normalized = text.replace(/\u00a0/g, " ");

  parsed.fullPalletPerLb = extractLabeledRate(normalized, [
    /full[\s-]*pallet(?:\s+quantity)?[^$\d]{0,40}\$?\s*(\d+(?:\.\d+)?)\s*\/?\s*(?:lb|pound)/i,
  ]);
  parsed.underPalletPerLb = extractLabeledRate(normalized, [
    /(?:less[\s-]*than[\s-]*pallet|under[\s-]*pallet|less than pallet)[^$\d]{0,40}\$?\s*(\d+(?:\.\d+)?)\s*\/?\s*(?:lb|pound)/i,
    /(?:price\s*\/\s*lb|price per lb)[^$\d]{0,12}\$?\s*(\d+(?:\.\d+)?)/i,
  ]);
  parsed.stumpPerSpool = extractSpoolCost(normalized);
  parsed.boxPer100lb = extractBoxCost(normalized);

  const cwtDelta = normalized.match(/\$?\s*(\d+(?:\.\d+)?)\s*\/\s*cwt\s*(increase|decrease|up|down)/i)
    || normalized.match(/\$?\s*(\d+(?:\.\d+)?)\s*(?:dollars?)?\s*per\s*cwt\s*(increase|decrease|up|down)/i);
  if (cwtDelta?.[1]) {
    const amount = Number(cwtDelta[1]);
    const down = /decrease|down/i.test(cwtDelta[2] || cwtDelta[0]);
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
  return parseCsvShared(text);
}

function looksLikeSku(value: string): boolean {
  const trimmed = value.trim();
  return /^[0-9]{3,5}[A-Z]{2}[0-9]{2,4}$/i.test(trimmed) || /^BW-[A-Z]{2}-[A-Z0-9-]+$/i.test(trimmed);
}

function isHeaderRow(row: string[]): boolean {
  const joined = row.map(normalizeHeader).join(" | ");
  const hasSkuCol = joined.includes("part") || joined.includes("sku");
  const hasPriceCol = joined.includes("weight") || joined.includes("price") || joined.includes("pallet") || joined.includes("gaylord") || joined.includes("bundle");
  return hasSkuCol && hasPriceCol && row.length >= 2;
}

function readPricePerLbCell(rows: string[][]): number | null {
  const first = rows[0] || [];
  const candidates = [first[1], first[0], first[2]];
  for (let i = 0; i < first.length; i++) {
    const cell = first[i] || "";
    if (!/price\s*\/\s*lb|price per lb/i.test(cell) && !(i === 1 && /price/i.test(cell))) continue;
    const inline = parseMoney(cell.replace(/price\s*(?:\/|per)\s*lb/i, ""));
    if (inline != null) return roundRate(inline);
    const neighbor = parseMoney(first[i + 1]);
    if (neighbor != null) return roundRate(neighbor);
  }
  for (const cell of candidates) {
    if (cell && /price\s*\/\s*lb|price per lb/i.test(cell)) {
      const inline = parseMoney(cell.replace(/.*?(\d+(?:\.\d+)?).*/, "$1"));
      if (inline != null) return roundRate(inline);
    }
  }
  return null;
}

function applyAmericanBalingRates(parsed: ParsedVendorRates, rows: string[][]): void {
  const pricePerLb = readPricePerLbCell(rows);
  if (pricePerLb != null && parsed.underPalletPerLb == null) {
    parsed.underPalletPerLb = pricePerLb;
  }
  const flatText = rows.map((r) => r.join(" ")).join("\n");
  const fromNotes = parseVendorText(flatText);
  if (fromNotes.fullPalletPerLb != null) parsed.fullPalletPerLb = fromNotes.fullPalletPerLb;
  if (fromNotes.underPalletPerLb != null) parsed.underPalletPerLb = fromNotes.underPalletPerLb;
  if (fromNotes.boxPer100lb != null) parsed.boxPer100lb = fromNotes.boxPer100lb;
  if (fromNotes.cwtIncrease != null) parsed.cwtIncrease = fromNotes.cwtIncrease;
  if (fromNotes.effectiveDate && !parsed.effectiveDate) parsed.effectiveDate = fromNotes.effectiveDate;
  if (/quoted as needed/i.test(flatText)) parsed.stumpPerSpool = null;
  else if (fromNotes.stumpPerSpool != null) parsed.stumpPerSpool = fromNotes.stumpPerSpool;
}

function fillComputedBundlePrices(parsed: ParsedVendorRates): void {
  for (const [sku, row] of Object.entries(parsed.skuOverrides)) {
    const catalog = WIRE_CATALOG.find((p) => p.sku === catalogSkuKey(sku));
    const weight = row.weightLb ?? catalog?.weightLb;
    if (weight == null) continue;
    if (row.underPalletPriceUsd == null && parsed.underPalletPerLb != null) {
      row.underPalletPriceUsd = roundMoney(weight * parsed.underPalletPerLb);
    }
    if (row.fullPalletPriceUsd == null && parsed.fullPalletPerLb != null) {
      row.fullPalletPriceUsd = roundMoney(weight * parsed.fullPalletPerLb);
    }
  }
}

export function parseVendorTable(rows: string[][]): ParsedVendorRates {
  const parsed = emptyParsed();
  if (!rows.length) return parsed;

  applyAmericanBalingRates(parsed, rows);

  let headerRow = -1;
  for (let i = 0; i < rows.length; i++) {
    if (isHeaderRow(rows[i])) {
      headerRow = i;
      break;
    }
  }

  if (headerRow < 0) {
    for (const row of rows) {
      const sku = row.find((c) => looksLikeSku(c));
      if (sku) {
        parsed.skuOverrides[catalogSkuKey(sku)] = {};
      }
    }
    fillComputedBundlePrices(parsed);
    return parsed;
  }

  const applyHeader = (headers: string[]) => {
    const skuIdx = headerIndex(headers, ["part number", "part", "sku", "american baling part"]);
    const weightIdx = headerIndex(headers, ["weight lb", "shipping weight", "weight"]);
    const bundleIdx = headerIndex(headers, ["price per bundle"]);
    let fullIdx = headerIndex(headers, ["full pallet price usd", "full pallet price", "full pallet"]);
    let underIdx = headerIndex(headers, ["less than pallet price usd", "less than pallet", "under pallet"]);
    const gaylordIdx = headerIndex(headers, ["bundles per gaylord", "bundles gaylord", "gaylord"]);
    if (bundleIdx >= 0 && underIdx < 0) underIdx = bundleIdx;
    if (bundleIdx >= 0 && fullIdx === bundleIdx) fullIdx = -1;
    return { skuIdx, weightIdx, fullIdx, underIdx, gaylordIdx };
  };

  let columns = applyHeader(rows[headerRow]);

  for (let i = headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isHeaderRow(row)) {
      columns = applyHeader(row);
      continue;
    }
    const skuRaw = (columns.skuIdx >= 0 ? row[columns.skuIdx] : row.find((c) => looksLikeSku(c))) || "";
    const sku = skuRaw.trim().toUpperCase();
    if (!sku || (!looksLikeSku(sku) && !SKU_SET.has(sku))) continue;
    const override: SkuCostOverride = {};
    const weight = parseMoney(columns.weightIdx >= 0 ? row[columns.weightIdx] : null);
    const full = parseMoney(columns.fullIdx >= 0 ? row[columns.fullIdx] : null);
    const under = parseMoney(columns.underIdx >= 0 ? row[columns.underIdx] : null);
    const gaylordRaw = columns.gaylordIdx >= 0 ? row[columns.gaylordIdx] : "";
    const gaylord = /straight\s*bundle/i.test(gaylordRaw || "") ? null : parseMoney(gaylordRaw);
    if (weight != null) override.weightLb = weight;
    if (full != null) override.fullPalletPriceUsd = full;
    if (under != null) override.underPalletPriceUsd = under;
    if (gaylord != null) override.bundlesPerGaylord = gaylord;
    else if (/straight\s*bundle/i.test(gaylordRaw || "")) override.bundlesPerGaylord = null;
    parsed.skuOverrides[catalogSkuKey(sku)] = override;
  }

  if (parsed.fullPalletPerLb == null || parsed.underPalletPerLb == null) {
    const inferred = inferRatesFromSkuRows(parsed.skuOverrides);
    if (parsed.fullPalletPerLb == null) parsed.fullPalletPerLb = inferred.full;
    if (parsed.underPalletPerLb == null) parsed.underPalletPerLb = inferred.under;
  }

  fillComputedBundlePrices(parsed);
  return parsed;
}

function inferRatesFromSkuRows(overrides: Record<string, SkuCostOverride>): { full: number | null; under: number | null } {
  const fullRates: number[] = [];
  const underRates: number[] = [];
  for (const [sku, row] of Object.entries(overrides)) {
    const catalog = WIRE_CATALOG.find((p) => p.sku === catalogSkuKey(sku));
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
    if (part.genericRows?.length) merged.genericRows = [...(merged.genericRows ?? []), ...part.genericRows];
    if (part.layout && part.layout !== "unknown") merged.layout = part.layout;
  }
  return merged;
}

function applyGenericFallback(parsed: ParsedVendorRates, input: { filename?: string | null; content?: Buffer; csvText?: string }): ParsedVendorRates {
  if (Object.keys(parsed.skuOverrides).length > 0) {
    parsed.layout = parsed.layout === "unknown" || !parsed.layout ? "abp" : parsed.layout;
    return parsed;
  }
  try {
    const generic = parseGenericPriceSheet({
      filename: input.filename,
      content: input.content,
      csvText: input.csvText,
    });
    if (!generic.rows.length) return parsed;
    parsed.genericRows = generic.rows;
    parsed.layout = generic.layout;
    parsed.notes.push(...generic.footnotes);
    if (!parsed.effectiveDate && generic.effectiveDate) parsed.effectiveDate = generic.effectiveDate;
    // Only copy explicit catalog SKUs (ABP part numbers). Suggested matches stay review-only.
    if (generic.layout === "abp") {
      for (const row of generic.rows) {
        const sku = row.catalogSku ? catalogSkuKey(row.catalogSku) : null;
        if (!sku) continue;
        parsed.skuOverrides[sku] = {
          ...(row.weightLb != null ? { weightLb: row.weightLb } : {}),
          ...(row.quantityTier === "full_pallet"
            ? { fullPalletPriceUsd: row.originalPrice }
            : { underPalletPriceUsd: row.originalPrice }),
          ...(row.bundlesPerPallet != null ? { bundlesPerGaylord: row.bundlesPerPallet } : {}),
        };
      }
    }
  } catch {
    return parsed;
  }
  return parsed;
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

function isSpreadsheetAttachment(attachment: AttachmentInput): boolean {
  const name = (attachment.filename || "").toLowerCase();
  const type = (attachment.contentType || "").toLowerCase();
  return (
    name.endsWith(".csv") ||
    name.endsWith(".xlsx") ||
    name.endsWith(".xls") ||
    type.includes("csv") ||
    type.includes("spreadsheet") ||
    type.includes("excel")
  );
}

function applyPreferredDate(parsed: ParsedVendorRates, ...sources: Array<string | null | undefined>): ParsedVendorRates {
  for (const source of sources) {
    const date = source ? parseEffectiveDate(source) : null;
    if (date) {
      parsed.effectiveDate = date;
      return parsed;
    }
  }
  return parsed;
}

export function parseVendorAttachmentUnits(attachment: AttachmentInput): ParsedVendorUnit[] {
  const filename = attachment.filename || null;
  const buf = attachmentBuffer(attachment);
  if (!buf) {
    return [{ parsed: emptyParsed(), sourceFilename: filename, spreadsheet: isSpreadsheetAttachment(attachment), parseError: "Attachment content was empty." }];
  }
  const name = (attachment.filename || "").toLowerCase();
  const type = (attachment.contentType || "").toLowerCase();

  try {
    if (name.endsWith(".csv") || type.includes("csv") || type === "text/plain") {
      const csvText = buf.toString("utf8");
      const parsed = applyGenericFallback(parseVendorTable(parseCsv(csvText)), { filename, content: buf, csvText });
      applyPreferredDate(parsed, filename, parsed.effectiveDate);
      return [{ parsed, sourceFilename: filename, spreadsheet: true, parseError: null }];
    }
    if (name.endsWith(".xlsx") || name.endsWith(".xls") || type.includes("spreadsheet") || type.includes("excel")) {
      const tables = readXlsxTables(buf);
      const units: ParsedVendorUnit[] = [];
      const dated = tables.map((table) => {
        const parsed = applyGenericFallback(parseVendorTable(table.rows), { filename, content: buf });
        applyPreferredDate(parsed, filename, table.name, parsed.effectiveDate);
        return { table, parsed };
      });
      const distinctDates = Array.from(new Set(dated.map((item) => item.parsed.effectiveDate).filter(Boolean)));
      if (distinctDates.length > 1) {
        for (const item of dated) {
          units.push({
            parsed: item.parsed,
            sourceFilename: filename ? `${filename} · ${item.table.name}` : item.table.name,
            spreadsheet: true,
            parseError:
              Object.keys(item.parsed.skuOverrides).length || item.parsed.genericRows?.length
                ? null
                : `Sheet ${item.table.name} parsed zero SKUs.`,
          });
        }
        return units;
      }
      const merged = mergeParsedRates(...dated.map((item) => item.parsed));
      applyPreferredDate(merged, filename, tables[0]?.name, merged.effectiveDate);
      return [
        {
          parsed: merged,
          sourceFilename: filename,
          spreadsheet: true,
          parseError:
            Object.keys(merged.skuOverrides).length || merged.genericRows?.length ? null : "Spreadsheet parsed zero SKUs.",
        },
      ];
    }
    if (name.endsWith(".txt") || type.startsWith("text/")) {
      const parsed = parseVendorText(buf.toString("utf8"));
      applyPreferredDate(parsed, filename, parsed.effectiveDate);
      return [{ parsed, sourceFilename: filename, spreadsheet: false, parseError: null }];
    }
    const asText = buf.toString("utf8");
    if (asText.includes(",") && asText.includes("\n")) {
      const parsed = applyGenericFallback(parseVendorTable(parseCsv(asText)), { filename, csvText: asText });
      applyPreferredDate(parsed, filename, parsed.effectiveDate);
      return [{ parsed, sourceFilename: filename, spreadsheet: true, parseError: null }];
    }
    const parsed = parseVendorText(asText);
    applyPreferredDate(parsed, filename, parsed.effectiveDate);
    return [{ parsed, sourceFilename: filename, spreadsheet: false, parseError: null }];
  } catch (error) {
    return [
      {
        parsed: emptyParsed(),
        sourceFilename: filename,
        spreadsheet: isSpreadsheetAttachment(attachment),
        parseError: error instanceof Error ? error.message : "Unable to parse attachment.",
      },
    ];
  }
}

export function parseVendorAttachment(attachment: AttachmentInput): ParsedVendorRates {
  const units = parseVendorAttachmentUnits(attachment);
  return mergeParsedRates(...units.map((unit) => unit.parsed));
}

function recoverMimePayload(input: {
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
}): { subject?: string | null; text?: string | null; attachments: AttachmentInput[] } {
  const attachments = [...(input.attachments ?? [])];
  let text = input.text ?? null;
  let subject = input.subject ?? null;
  if (looksLikeRawMime(text)) {
    const extracted = parseInboundMime(text || "");
    if (extracted.subject && !subject) subject = extracted.subject;
    text = extracted.text || "";
    for (const file of extracted.attachments) {
      const already = attachments.some((item) => item.filename === file.filename && item.contentBase64 === file.contentBase64);
      if (!already) attachments.push(file);
    }
  }
  return { subject, text, attachments };
}

export function parseVendorEmailUnits(input: {
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
}): ParsedVendorUnit[] {
  const recovered = recoverMimePayload(input);
  const spreadsheetUnits: ParsedVendorUnit[] = [];
  const otherParts: ParsedVendorRates[] = [];
  if (recovered.subject) otherParts.push(parseVendorText(recovered.subject));
  if (recovered.text) otherParts.push(parseVendorText(recovered.text));
  if (recovered.text && /part[_\s-]*number|sku/i.test(recovered.text) && recovered.text.includes(",")) {
    otherParts.push(parseVendorTable(parseCsv(recovered.text)));
  }

  for (const attachment of recovered.attachments) {
    const units = parseVendorAttachmentUnits(attachment);
    if (units.some((unit) => unit.spreadsheet)) spreadsheetUnits.push(...units);
    else otherParts.push(...units.map((unit) => unit.parsed));
  }

  if (!spreadsheetUnits.length) {
    const merged = mergeParsedRates(...otherParts);
    if (!merged.effectiveDate) merged.effectiveDate = parseEffectiveDate([recovered.subject, recovered.text].filter(Boolean).join("\n"));
    return [{ parsed: merged, sourceFilename: recovered.attachments[0]?.filename ?? null, spreadsheet: false, parseError: null }];
  }

  return spreadsheetUnits.map((unit) => {
    const parsed = { ...unit.parsed, skuOverrides: { ...unit.parsed.skuOverrides }, notes: [...unit.parsed.notes] };
    const fallback = mergeParsedRates(...otherParts);
    if (parsed.fullPalletPerLb == null) parsed.fullPalletPerLb = fallback.fullPalletPerLb;
    if (parsed.underPalletPerLb == null) parsed.underPalletPerLb = fallback.underPalletPerLb;
    if (parsed.boxPer100lb == null) parsed.boxPer100lb = fallback.boxPer100lb;
    if (parsed.cwtIncrease == null) parsed.cwtIncrease = fallback.cwtIncrease;
    if (!parsed.effectiveDate) parsed.effectiveDate = fallback.effectiveDate;
    fillComputedBundlePrices(parsed);
    return { ...unit, parsed };
  });
}

export function parseVendorSubmission(input: {
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
}): ParsedVendorRates {
  const units = parseVendorEmailUnits(input);
  if (units.length === 1) return units[0].parsed;
  const dates = Array.from(new Set(units.map((unit) => unit.parsed.effectiveDate).filter(Boolean)));
  if (dates.length > 1) return units[0].parsed;
  return mergeParsedRates(...units.map((unit) => unit.parsed));
}

export function skuMatchSummary(parsed: ParsedVendorRates): {
  matched: number;
  catalog: number;
  unmatchedCatalog: string[];
  unknownSkus: string[];
} {
  const catalogSkus = WIRE_CATALOG.map((p) => p.sku);
  const overrideSkus = Object.keys(parsed.skuOverrides);
  const unmatchedCatalog = catalogSkus.filter((sku) => !parsed.skuOverrides[sku]);
  const unknownSkus = overrideSkus.filter((sku) => !SKU_SET.has(catalogSkuKey(sku)));
  return {
    matched: catalogSkus.length - unmatchedCatalog.length,
    catalog: catalogSkus.length,
    unmatchedCatalog,
    unknownSkus,
  };
}
