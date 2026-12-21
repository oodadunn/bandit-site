/**
 * Turn a parsed vendor price sheet into vendor-facing line items and
 * clarifying questions. Output is vendor COST only — never retail or margin.
 */
import { getWireSku } from "@/lib/wire-catalog";
import { looksLikeRawMime } from "@/lib/inbound-mime";
import {
  parseCsv,
  type AttachmentInput,
  type ParsedVendorRates,
  type SkuCostOverride,
} from "@/lib/vendor-pricing-parser";

export type VendorPriceItemKind = "sku" | "rate" | "described";

export type VendorPriceField = "gauge" | "length" | "finish" | "unit" | "price";

export type VendorPriceItem = {
  id: string;
  kind: VendorPriceItemKind;
  sku: string | null;
  gauge: string | null;
  length: string | null;
  finish: string | null;
  typeLabel: string;
  unit: string | null;
  unitCost: number | null;
  sourceLine: string | null;
  missingFields: VendorPriceField[];
};

export type VendorParseDisposition = "clean" | "partial" | "empty";

export type VendorParseReview = {
  disposition: VendorParseDisposition;
  items: VendorPriceItem[];
  completeItems: VendorPriceItem[];
  incompleteItems: VendorPriceItem[];
  questions: string[];
  effectiveDate: string | null;
};

const FINISH_PATTERNS: Array<{ re: RegExp; label: string }> = [
  { re: /\bblack[\s-]*annealed\b|\bannealed\b|\bba\b/i, label: "Black Annealed" },
  { re: /\bhigh[\s-]*tensile\b|\bht\b/i, label: "High Tensile" },
  { re: /\bgalvanized\b|\bgalv(?:anised)?\b|\bgv\b/i, label: "Galvanized" },
];

const SKU_PATTERN = /\b(\d{2})(\d{2})(GV|BA|HT)(\d{2,4})\b/i;

function money(n: number): string {
  return `$${n.toFixed(n >= 10 ? 2 : 4).replace(/0+$/, "").replace(/\.$/, "")}`;
}

function formatUnitCost(item: VendorPriceItem): string {
  if (item.unitCost == null) return "—";
  const unit = item.unit ? `/${item.unit.replace(/^\//, "")}` : "";
  return `${money(item.unitCost)}${unit}`;
}

export function formatVendorUnitCost(item: VendorPriceItem): string {
  return formatUnitCost(item);
}

function decodeSku(sku: string): { gauge: string; length: string; finish: string } | null {
  const match = sku.trim().toUpperCase().match(/^(\d{2})(\d{2})(GV|BA|HT)(\d{2,4})$/);
  if (!match) return null;
  const finish = match[3] === "GV" ? "Galvanized" : match[3] === "BA" ? "Black Annealed" : "High Tensile";
  return {
    length: `${Number(match[1])} ft`,
    gauge: `${Number(match[2])} ga`,
    finish,
  };
}

function finishFromText(text: string): string | null {
  for (const pattern of FINISH_PATTERNS) {
    if (pattern.re.test(text)) return pattern.label;
  }
  return null;
}

function gaugeFromText(text: string): string | null {
  const match = text.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:ga|gauge)\b/i);
  return match ? `${match[1]} ga` : null;
}

function lengthFromText(text: string): string | null {
  const match = text.match(/\b(\d{1,2}(?:\.\d+)?)\s*(?:ft|foot|feet|')\b/i);
  return match ? `${match[1]} ft` : null;
}

function unitFromText(text: string): string | null {
  if (/\b(?:\/\s*lb|per\s*(?:lb|pound)|\/\s*pound)\b/i.test(text)) return "lb";
  if (/\b(?:\/\s*bundle|per\s*bundle|bundle)\b/i.test(text)) return "bundle";
  if (/\b(?:\/\s*spool|per\s*spool|spool)\b/i.test(text)) return "spool";
  if (/\b(?:\/\s*box|per\s*box|100[\s-]*lb)\b/i.test(text)) return "box";
  if (/\b(?:\/\s*cwt|per\s*cwt)\b/i.test(text)) return "cwt";
  return null;
}

function priceFromText(text: string): number | null {
  const labeled = text.match(/\$\s*(\d+(?:\.\d+)?)/);
  if (labeled) {
    const n = Number(labeled[1]);
    return Number.isFinite(n) ? n : null;
  }
  const trailing = text.match(/\b(\d+\.\d{2,4})\b/);
  if (trailing) {
    const n = Number(trailing[1]);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function missingForSkuItem(item: Omit<VendorPriceItem, "missingFields" | "typeLabel" | "id">): VendorPriceField[] {
  const missing: VendorPriceField[] = [];
  if (!item.gauge) missing.push("gauge");
  if (!item.length) missing.push("length");
  if (!item.finish) missing.push("finish");
  if (!item.unit) missing.push("unit");
  if (item.unitCost == null) missing.push("price");
  return missing;
}

function missingForRateItem(item: Omit<VendorPriceItem, "missingFields" | "typeLabel" | "id">): VendorPriceField[] {
  const missing: VendorPriceField[] = [];
  if (!item.finish && !item.length) missing.push("finish");
  if (!item.unit) missing.push("unit");
  if (item.unitCost == null) missing.push("price");
  return missing;
}

function typeLabelFor(item: Omit<VendorPriceItem, "typeLabel" | "missingFields" | "id">): string {
  if (item.kind === "rate") return item.length || item.finish || "Rate";
  const parts = [item.gauge, item.length, item.finish].filter(Boolean);
  if (parts.length) return parts.join(" · ");
  if (item.sku) return item.sku;
  return item.sourceLine?.slice(0, 80) || "Unclear item";
}

function finalizeItem(
  partial: Omit<VendorPriceItem, "missingFields" | "typeLabel" | "id"> & { id?: string }
): VendorPriceItem {
  const missingFields = partial.kind === "rate" ? missingForRateItem(partial) : missingForSkuItem(partial);
  return {
    ...partial,
    id: partial.id || partial.sku || partial.sourceLine || partial.finish || "item",
    typeLabel: typeLabelFor(partial),
    missingFields,
  };
}

function skuUnitAndPrice(
  override: SkuCostOverride,
  parsed: ParsedVendorRates
): { unit: string | null; unitCost: number | null } {
  if (override.underPalletPriceUsd != null) return { unit: "bundle", unitCost: override.underPalletPriceUsd };
  if (override.fullPalletPriceUsd != null) return { unit: "bundle", unitCost: override.fullPalletPriceUsd };
  if (parsed.underPalletPerLb != null) return { unit: "lb", unitCost: parsed.underPalletPerLb };
  if (parsed.fullPalletPerLb != null) return { unit: "lb", unitCost: parsed.fullPalletPerLb };
  return { unit: null, unitCost: null };
}

function itemsFromSkuOverrides(parsed: ParsedVendorRates): VendorPriceItem[] {
  return Object.entries(parsed.skuOverrides).map(([sku, override]) => {
    const product = getWireSku(sku);
    const decoded = decodeSku(sku);
    const { unit, unitCost } = skuUnitAndPrice(override, parsed);
    return finalizeItem({
      kind: "sku",
      sku,
      gauge: product ? `${product.gaugeLabel} ga` : decoded?.gauge ?? null,
      length: product?.lengthLabel ?? decoded?.length ?? null,
      finish: product?.finish ?? decoded?.finish ?? null,
      unit,
      unitCost,
      sourceLine: sku,
    });
  });
}

function rateItem(label: string, unit: string, unitCost: number | null): VendorPriceItem {
  return finalizeItem({
    kind: "rate",
    sku: null,
    gauge: null,
    length: label,
    finish: label,
    unit,
    unitCost,
    sourceLine: label,
  });
}

function itemsFromRates(parsed: ParsedVendorRates): VendorPriceItem[] {
  const items: VendorPriceItem[] = [];
  if (parsed.fullPalletPerLb != null) items.push(rateItem("Full pallet", "lb", parsed.fullPalletPerLb));
  if (parsed.underPalletPerLb != null) items.push(rateItem("Under pallet", "lb", parsed.underPalletPerLb));
  if (parsed.stumpPerSpool != null) items.push(rateItem("Stump / spool", "spool", parsed.stumpPerSpool));
  if (parsed.boxPer100lb != null) items.push(rateItem("100 lb box", "box", parsed.boxPer100lb));
  if (parsed.cwtIncrease != null && parsed.fullPalletPerLb == null && parsed.underPalletPerLb == null) {
    items.push(rateItem("CWT adjustment", "lb", parsed.cwtIncrease));
  }
  return items;
}

function looksLikeRateLine(line: string): boolean {
  return /full[\s-]*pallet|under[\s-]*pallet|less[\s-]*than[\s-]*pallet|price\s*\/\s*lb|price per lb|\/\s*cwt|per\s*cwt|stump|100[\s-]*lb\s*box/i.test(
    line
  );
}

function looksLikeCandidateLine(line: string): boolean {
  if (line.length < 4) return false;
  if (/^part[_\s-]*number|^sku\b|^gauge\b/i.test(line)) return false;
  const hasProductHint = SKU_PATTERN.test(line) || /\b(?:ga|gauge|ft|foot|feet|tie|wire|galvanized|annealed|bundle)\b/i.test(line);
  const hasPriceHint = /\$|\d+\.\d{2}/.test(line);
  return hasProductHint && (hasPriceHint || /\b(?:ga|gauge|ft)\b/i.test(line));
}

function itemFromDescribedLine(line: string): VendorPriceItem | null {
  const skuMatch = line.match(SKU_PATTERN);
  const sku = skuMatch ? skuMatch[0].toUpperCase() : null;
  const product = sku ? getWireSku(sku) : undefined;
  const decoded = sku ? decodeSku(sku) : null;
  const gauge = (product ? `${product.gaugeLabel} ga` : null) || decoded?.gauge || gaugeFromText(line);
  const length = product?.lengthLabel || decoded?.length || lengthFromText(line);
  const finish = product?.finish || decoded?.finish || finishFromText(line);
  const unit = unitFromText(line);
  const unitCost = priceFromText(line);
  if (!sku && !gauge && !length && !finish && unitCost == null) return null;
  return finalizeItem({
    kind: sku ? "sku" : "described",
    sku,
    gauge,
    length,
    finish,
    unit,
    unitCost,
    sourceLine: line.trim(),
  });
}

function describedItemsFromText(text: string, existingSkus: Set<string>): VendorPriceItem[] {
  const items: VendorPriceItem[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || looksLikeRateLine(line) || !looksLikeCandidateLine(line)) continue;
    const item = itemFromDescribedLine(line);
    if (!item) continue;
    if (item.sku && existingSkus.has(item.sku)) continue;
    items.push(item);
    if (item.sku) existingSkus.add(item.sku);
  }
  return items;
}

function headerIndex(headers: string[], candidates: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  for (const candidate of candidates) {
    const idx = normalized.findIndex((h) => h === candidate || h.includes(candidate));
    if (idx >= 0) return idx;
  }
  return -1;
}

function itemsFromLooseTable(rows: string[][], existingSkus: Set<string>): VendorPriceItem[] {
  if (rows.length < 2) return [];
  let headerRow = -1;
  for (let i = 0; i < rows.length; i++) {
    const joined = rows[i].join(" ").toLowerCase();
    if ((joined.includes("gauge") || joined.includes("length") || joined.includes("finish") || joined.includes("price")) && rows[i].length >= 2) {
      headerRow = i;
      break;
    }
  }
  if (headerRow < 0) return [];
  const headers = rows[headerRow];
  const skuIdx = headerIndex(headers, ["part number", "part", "sku"]);
  const gaugeIdx = headerIndex(headers, ["gauge", "ga"]);
  const lengthIdx = headerIndex(headers, ["length", "ft"]);
  const finishIdx = headerIndex(headers, ["finish", "type", "coating"]);
  const unitIdx = headerIndex(headers, ["unit", "uom"]);
  const priceIdx = headerIndex(headers, ["unit price", "price", "cost", "rate"]);
  if (gaugeIdx < 0 && lengthIdx < 0 && finishIdx < 0 && skuIdx < 0) return [];

  const items: VendorPriceItem[] = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const row = rows[i];
    const sku = (skuIdx >= 0 ? row[skuIdx] : "")?.trim().toUpperCase() || null;
    if (sku && existingSkus.has(sku)) continue;
    const product = sku ? getWireSku(sku) : undefined;
    const decoded = sku ? decodeSku(sku) : null;
    const gaugeRaw = gaugeIdx >= 0 ? row[gaugeIdx] : "";
    const lengthRaw = lengthIdx >= 0 ? row[lengthIdx] : "";
    const finishRaw = finishIdx >= 0 ? row[finishIdx] : "";
    const unitRaw = unitIdx >= 0 ? row[unitIdx] : "";
    const priceRaw = priceIdx >= 0 ? row[priceIdx] : "";
    const gauge = product ? `${product.gaugeLabel} ga` : decoded?.gauge || (gaugeRaw ? `${gaugeRaw.replace(/[^\d.]/g, "")} ga`.replace(/^ ga$/, "") : null) || gaugeFromText(row.join(" "));
    const length = product?.lengthLabel || decoded?.length || (lengthRaw ? `${lengthRaw.replace(/[^\d.]/g, "")} ft`.replace(/^ ft$/, "") : null) || lengthFromText(row.join(" "));
    const finish = product?.finish || decoded?.finish || finishFromText(finishRaw || row.join(" "));
    const unit = unitFromText(unitRaw) || unitFromText(row.join(" ")) || (priceRaw ? "bundle" : null);
    const unitCost = priceFromText(priceRaw) ?? (priceRaw ? Number(String(priceRaw).replace(/[$,]/g, "")) : null);
    if (!sku && !gauge && !length && !finish && (unitCost == null || !Number.isFinite(unitCost))) continue;
    items.push(
      finalizeItem({
        kind: sku ? "sku" : "described",
        sku,
        gauge: gauge && gauge !== " ga" ? gauge : null,
        length: length && length !== " ft" ? length : null,
        finish,
        unit,
        unitCost: unitCost != null && Number.isFinite(unitCost) ? unitCost : null,
        sourceLine: row.join(" | "),
      })
    );
    if (sku) existingSkus.add(sku);
  }
  return items;
}

function attachmentText(attachment: AttachmentInput): string | null {
  if (attachment.content) return attachment.content.toString("utf8");
  if (attachment.contentBase64) return Buffer.from(attachment.contentBase64, "base64").toString("utf8");
  return null;
}

export function extractVendorPriceItems(input: {
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
  parsed: ParsedVendorRates;
}): VendorPriceItem[] {
  const skuItems = itemsFromSkuOverrides(input.parsed);
  const existingSkus = new Set(skuItems.map((item) => item.sku).filter((sku): sku is string => Boolean(sku)));
  const described: VendorPriceItem[] = [];

  const blobs = [input.subject, looksLikeRawMime(input.text) ? null : input.text].filter((value): value is string => Boolean(value?.trim()));
  for (const attachment of input.attachments ?? []) {
    const name = (attachment.filename || "").toLowerCase();
    const type = (attachment.contentType || "").toLowerCase();
    if (name.endsWith(".xlsx") || name.endsWith(".xls") || type.includes("spreadsheet") || type.includes("excel")) {
      continue;
    }
    const text = attachmentText(attachment);
    if (!text || looksLikeRawMime(text)) continue;
    if (name.endsWith(".csv") || type.includes("csv") || text.includes(",")) {
      described.push(...itemsFromLooseTable(parseCsv(text), existingSkus));
    }
    blobs.push(text);
  }

  if (input.text && !looksLikeRawMime(input.text) && input.text.includes(",")) {
    described.push(...itemsFromLooseTable(parseCsv(input.text), existingSkus));
  }

  for (const blob of blobs) {
    described.push(...describedItemsFromText(blob, existingSkus));
  }

  const rateItems = skuItems.length || described.length ? [] : itemsFromRates(input.parsed);
  const combined = [...skuItems, ...described, ...rateItems];
  if (!combined.length) return itemsFromRates(input.parsed);
  return combined;
}

function fieldList(fields: VendorPriceField[]): string {
  const labels: Record<VendorPriceField, string> = {
    gauge: "gauge",
    length: "length",
    finish: "finish (galvanized vs. black annealed)",
    unit: "unit (per lb, bundle, spool, or box)",
    price: "unit price",
  };
  if (fields.length === 1) return labels[fields[0]];
  if (fields.length === 2) return `${labels[fields[0]]} and ${labels[fields[1]]}`;
  return `${fields.slice(0, -1).map((field) => labels[field]).join(", ")}, and ${labels[fields[fields.length - 1]]}`;
}

function itemHint(item: VendorPriceItem): string {
  if (item.sku) return item.sku;
  if (item.length && !item.gauge) return `the ${item.length} tie line`;
  if (item.sourceLine) return `"${item.sourceLine.slice(0, 80)}"`;
  return item.typeLabel;
}

export function clarifyingQuestionsForReview(input: {
  items: VendorPriceItem[];
  flags?: Array<{ code: string; message: string }>;
  rawText?: string | null;
}): string[] {
  const questions: string[] = [];
  if (!input.items.length) {
    questions.push(
      "We didn't spot a price table in the email body — feel free to reply with the updated rates in plain text or CSV/PDF and we'll get it synced right away."
    );
    return questions;
  }

  for (const item of input.items) {
    if (!item.missingFields.length) continue;
    questions.push(`Could you confirm the ${fieldList(item.missingFields)} for ${itemHint(item)}?`);
  }

  for (const flag of input.flags ?? []) {
    if (flag.code === "full_pallet_swing" || flag.code === "under_pallet_swing") {
      questions.push(`Could you confirm this update? ${flag.message} We want to make sure we recorded the new vendor rate correctly.`);
    }
  }

  const text = input.rawText || "";
  if (/\b(?:tbd|call for price|see attached|price on request)\b/i.test(text) && !questions.length) {
    questions.push("A few lines look incomplete or marked TBD — could you reply with the missing unit prices so we can stage the full sheet?");
  }

  return Array.from(new Set(questions));
}

export function reviewVendorParse(input: {
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
  parsed: ParsedVendorRates;
  flags?: Array<{ code: string; message: string; severity?: string }>;
}): VendorParseReview {
  const items = extractVendorPriceItems(input);
  const completeItems = items.filter((item) => item.missingFields.length === 0);
  const incompleteItems = items.filter((item) => item.missingFields.length > 0);
  const questions = clarifyingQuestionsForReview({
    items,
    flags: input.flags,
    rawText: [input.subject, input.text].filter(Boolean).join("\n"),
  });
  const unusualJump = (input.flags ?? []).some((flag) => flag.code === "full_pallet_swing" || flag.code === "under_pallet_swing");
  const errorFlags = (input.flags ?? []).filter((flag) => "severity" in flag && (flag as { severity?: string }).severity === "error");
  let disposition: VendorParseDisposition = "clean";
  if (!items.length) disposition = "empty";
  else if (incompleteItems.length || unusualJump || questions.length || errorFlags.length) disposition = "partial";
  return {
    disposition,
    items,
    completeItems,
    incompleteItems,
    questions,
    effectiveDate: input.parsed.effectiveDate,
  };
}
