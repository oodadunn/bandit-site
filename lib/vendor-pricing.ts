/**
 * Private vendor pricing engine.
 * Vendor cost, vendor identity, and margin stay on the server.
 */
import { getSiteBaseUrl } from "@/lib/stripe";
import { orderNotifyEmail, sendEmail, wrapEmailHtml, type EmailPayload, type EmailResult } from "@/lib/email";
import {
  buildVendorClarifyingEmail,
  buildVendorConfirmationEmail,
  extractEmailAddress,
  vendorAutoReplySkipReason,
  type InboundMailHeaders,
  type VendorEmailOutcome,
} from "@/lib/vendor-pricing-emails";
import { reviewVendorParse } from "@/lib/vendor-pricing-line-items";
import {
  applyRetailSnapshot,
  formatUsdFromCents,
  getActiveRetailSnapshot,
  retailQuoteForSku,
  unitAmountCentsForWeight,
} from "@/lib/pricing";
import { getWireSku, WIRE_CATALOG } from "@/lib/wire-catalog";
import {
  parseVendorEmailUnits,
  parseVendorSubmission,
  skuMatchSummary,
  type AttachmentInput,
  type ParsedVendorRates,
  type SkuCostOverride,
} from "@/lib/vendor-pricing-parser";
import {
  findVendorByEmail,
  getSubmission,
  getVendorProfile,
  insertPublishedRetail,
  insertSubmission,
  latestApprovedVendorCosts,
  listSubmissions,
  updateSubmission,
  type SubmissionSource,
  type VendorPriceSubmission,
  type VendorProfile,
} from "@/lib/vendor-pricing-store";
import { createAdminPricingToken } from "@/lib/vendor-pricing-tokens";
import { ensurePublishedRetailRates, invalidatePublishedRetailCache } from "@/lib/published-retail";
import { looksLikeRawMime, parseInboundMime } from "@/lib/inbound-mime";

type SendEmailFn = (payload: EmailPayload) => Promise<EmailResult>;
let sendEmailImpl: SendEmailFn = sendEmail;

export function setVendorPricingSendEmailForTests(fn: SendEmailFn | null): void {
  sendEmailImpl = fn ?? sendEmail;
}

async function sendPricingEmail(payload: EmailPayload): Promise<EmailResult> {
  try {
    return await sendEmailImpl(payload);
  } catch (error) {
    console.error("vendor pricing email failed", error);
    return { ok: false, transport: "log", error: error instanceof Error ? error.message : "send failed" };
  }
}

export const DEFAULT_MARGIN = 0.25;
const SWING_THRESHOLD = 0.1;
const MIN_WIRE_RATE = 0.25;
const MAX_WIRE_RATE = 10;
const MIN_BOX_COST = 10;
const MAX_BOX_COST = 1000;

export type ValidationFlag = {
  code: string;
  message: string;
  severity: "warning" | "error";
};

export type RetailComparisonRow = {
  sku: string;
  oldBundle: string;
  newBundle: string;
  oldPallet: string | null;
  newPallet: string | null;
};

export type SubmissionNotesMeta = {
  sourceFilename?: string | null;
  spreadsheetAttached?: boolean;
  parseError?: string | null;
  skuMatched?: number;
  catalogSkuCount?: number;
  unmatchedSkus?: string[];
  vendorNotes?: string | null;
};

export function retailFromCost(cost: number, margin = DEFAULT_MARGIN): number {
  if (margin >= 1) throw new Error("Margin must be less than 1.");
  return cost / (1 - margin);
}

export function roundRetailRate(rate: number): number {
  return Math.round(rate * 100) / 100;
}

export function applyCwtIncrease(currentPerLb: number, cwtIncreasePerLb: number): number {
  return Math.round((currentPerLb + cwtIncreasePerLb) * 10000) / 10000;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function currentVendorBaseline(margin = DEFAULT_MARGIN): { full: number; under: number } {
  const snapshot = getActiveRetailSnapshot();
  return {
    full: snapshot.fullPalletRetailPerLb * (1 - margin),
    under: snapshot.underPalletRetailPerLb * (1 - margin),
  };
}

export function encodeSubmissionNotes(meta: SubmissionNotesMeta): string {
  return JSON.stringify(meta);
}

export function decodeSubmissionNotes(notes: string | null | undefined): SubmissionNotesMeta {
  if (!notes) return {};
  try {
    const parsed = JSON.parse(notes) as SubmissionNotesMeta;
    if (parsed && typeof parsed === "object" && ("sourceFilename" in parsed || "skuMatched" in parsed || "spreadsheetAttached" in parsed)) {
      return parsed;
    }
  } catch {
    return { vendorNotes: notes };
  }
  return { vendorNotes: notes };
}

export function resolveParsedRates(
  parsed: ParsedVendorRates,
  baseline?: { fullPalletPerLb: number | null; underPalletPerLb: number | null }
): ParsedVendorRates {
  const next = { ...parsed, skuOverrides: { ...parsed.skuOverrides } };
  const baseFull = baseline?.fullPalletPerLb ?? currentVendorBaseline().full;
  const baseUnder = baseline?.underPalletPerLb ?? currentVendorBaseline().under;
  if (next.fullPalletPerLb == null && next.cwtIncrease != null && baseFull != null) {
    next.fullPalletPerLb = applyCwtIncrease(baseFull, next.cwtIncrease);
  }
  if (next.underPalletPerLb == null && next.cwtIncrease != null && baseUnder != null) {
    next.underPalletPerLb = applyCwtIncrease(baseUnder, next.cwtIncrease);
  }
  if (!next.effectiveDate) next.effectiveDate = todayIso();
  return next;
}

function rateOutOfRange(value: number | null, min: number, max: number): boolean {
  return value != null && (value < min || value > max);
}

export function validateParsedRates(
  parsed: ParsedVendorRates,
  previous?: { fullPalletPerLb: number | null; underPalletPerLb: number | null },
  context?: SubmissionNotesMeta
): ValidationFlag[] {
  const flags: ValidationFlag[] = [];
  if (parsed.fullPalletPerLb == null && parsed.underPalletPerLb == null && !Object.keys(parsed.skuOverrides).length) {
    flags.push({ code: "missing_rates", message: "No full-pallet or under-pallet rate was found.", severity: "error" });
  }
  if (context?.parseError) {
    flags.push({
      code: "attachment_parse_failed",
      message: `Attached spreadsheet failed to parse: ${context.parseError}`,
      severity: "error",
    });
  }
  if (context?.spreadsheetAttached && Object.keys(parsed.skuOverrides).length === 0) {
    flags.push({
      code: "zero_skus",
      message: "Zero SKUs parsed from the attached spreadsheet.",
      severity: "error",
    });
  }
  if (
    rateOutOfRange(parsed.fullPalletPerLb, MIN_WIRE_RATE, MAX_WIRE_RATE) ||
    rateOutOfRange(parsed.underPalletPerLb, MIN_WIRE_RATE, MAX_WIRE_RATE)
  ) {
    flags.push({
      code: "out_of_range_price",
      message: "A parsed wire rate is outside the expected vendor cost range.",
      severity: "error",
    });
  }
  if (rateOutOfRange(parsed.boxPer100lb, MIN_BOX_COST, MAX_BOX_COST)) {
    flags.push({
      code: "out_of_range_price",
      message: "The parsed box-wire cost is outside the expected range.",
      severity: "error",
    });
  }

  const catalogSkus = new Set(WIRE_CATALOG.map((p) => p.sku));
  const overrideSkus = Object.keys(parsed.skuOverrides);
  if (overrideSkus.length) {
    const missing = [...catalogSkus].filter((sku) => !parsed.skuOverrides[sku]);
    const unknown = overrideSkus.filter((sku) => !catalogSkus.has(sku));
    if (missing.length) {
      flags.push({
        code: "missing_skus",
        message: `${missing.length} catalog SKU${missing.length === 1 ? "" : "s"} missing from the sheet.`,
        severity: "warning",
      });
    }
    if (unknown.length) {
      flags.push({
        code: "unknown_skus",
        message: `Unknown part numbers: ${unknown.slice(0, 8).join(", ")}${unknown.length > 8 ? "…" : ""}.`,
        severity: "warning",
      });
    }
    for (const sku of overrideSkus) {
      const product = getWireSku(sku);
      const row = parsed.skuOverrides[sku];
      if (!product || !row) continue;
      if (row.weightLb != null && Math.abs(row.weightLb - product.weightLb) > 0.15) {
        flags.push({
          code: "weight_mismatch",
          message: `${sku} sheet weight ${row.weightLb} lb differs from catalog ${product.weightLb} lb.`,
          severity: "warning",
        });
      }
      if (parsed.underPalletPerLb != null && row.underPalletPriceUsd != null) {
        const expected = product.weightLb * parsed.underPalletPerLb;
        if (Math.abs(expected - row.underPalletPriceUsd) > 0.05) {
          flags.push({
            code: "bundle_price_mismatch",
            message: `${sku} under-pallet bundle price does not match weight × rate within $0.05.`,
            severity: "warning",
          });
        }
      }
      if (parsed.fullPalletPerLb != null && row.fullPalletPriceUsd != null) {
        const expected = product.weightLb * parsed.fullPalletPerLb;
        if (Math.abs(expected - row.fullPalletPriceUsd) > 0.05) {
          flags.push({
            code: "bundle_price_mismatch",
            message: `${sku} full-pallet bundle price does not match weight × rate within $0.05.`,
            severity: "warning",
          });
        }
      }
    }
  }

  const prevFull = previous?.fullPalletPerLb;
  const prevUnder = previous?.underPalletPerLb;
  if (prevFull && parsed.fullPalletPerLb != null) {
    const swing = Math.abs(parsed.fullPalletPerLb - prevFull) / prevFull;
    if (swing > SWING_THRESHOLD) {
      flags.push({
        code: "full_pallet_swing",
        message: `Full-pallet cost moved ${(swing * 100).toFixed(1)}% versus the last approved rate.`,
        severity: "warning",
      });
    }
  }
  if (prevUnder && parsed.underPalletPerLb != null) {
    const swing = Math.abs(parsed.underPalletPerLb - prevUnder) / prevUnder;
    if (swing > SWING_THRESHOLD) {
      flags.push({
        code: "under_pallet_swing",
        message: `Under-pallet cost moved ${(swing * 100).toFixed(1)}% versus the last approved rate.`,
        severity: "warning",
      });
    }
  }
  return flags;
}

export function submissionHasErrorFlags(flags: unknown): boolean {
  return Array.isArray(flags) && flags.some((flag) => flag && typeof flag === "object" && (flag as ValidationFlag).severity === "error");
}

export function submissionApprovalBlockReason(submission: VendorPriceSubmission): string | null {
  const flags = Array.isArray(submission.validation_flags) ? (submission.validation_flags as ValidationFlag[]) : [];
  if (submissionHasErrorFlags(flags)) {
    return flags.find((flag) => flag.severity === "error")?.message || "This submission has validation errors.";
  }
  const meta = decodeSubmissionNotes(submission.notes);
  const skuCount = Object.keys(submission.parsed_sku_overrides || {}).length;
  if (meta.spreadsheetAttached && skuCount === 0) {
    return "Zero SKUs were parsed from the attached spreadsheet.";
  }
  if (submission.parsed_full_pallet_per_lb == null && submission.parsed_under_pallet_per_lb == null && skuCount === 0) {
    return "Parsed vendor costs are missing.";
  }
  if (meta.parseError) {
    return `Attached spreadsheet failed to parse: ${meta.parseError}`;
  }
  return null;
}

export type ComputedRetail = {
  defaultMargin: number;
  fullPalletRetailPerLb: number;
  underPalletRetailPerLb: number;
  stumpRetailPerSpool: number | null;
  boxRetailPer100lb: number | null;
  skuRetailOverrides: Record<string, { underPalletUnitCents: number; fullPalletUnitCents?: number }>;
};

export function computeRetailFromCosts(
  parsed: {
    fullPalletPerLb: number | null;
    underPalletPerLb: number | null;
    stumpPerSpool: number | null;
    boxPer100lb: number | null;
    skuOverrides?: Record<string, SkuCostOverride>;
  },
  margin = DEFAULT_MARGIN
): ComputedRetail {
  const snapshot = getActiveRetailSnapshot();
  const fullCost = parsed.fullPalletPerLb ?? snapshot.fullPalletRetailPerLb * (1 - margin);
  const underCost = parsed.underPalletPerLb ?? snapshot.underPalletRetailPerLb * (1 - margin);
  const fullRetail = roundRetailRate(retailFromCost(fullCost, margin));
  const underRetail = roundRetailRate(retailFromCost(underCost, margin));
  const skuRetailOverrides: ComputedRetail["skuRetailOverrides"] = {};

  for (const product of WIRE_CATALOG) {
    const override = parsed.skuOverrides?.[product.sku];
    const underUnit =
      override?.underPalletPriceUsd != null
        ? Math.round(retailFromCost(override.underPalletPriceUsd, margin) * 100)
        : unitAmountCentsForWeight(product.weightLb, underRetail);
    const fullUnit =
      product.bundlesPerGaylord == null
        ? undefined
        : override?.fullPalletPriceUsd != null
          ? Math.round(retailFromCost(override.fullPalletPriceUsd, margin) * 100)
          : unitAmountCentsForWeight(product.weightLb, fullRetail);
    skuRetailOverrides[product.sku] = {
      underPalletUnitCents: underUnit,
      ...(fullUnit != null ? { fullPalletUnitCents: fullUnit } : {}),
    };
  }

  return {
    defaultMargin: margin,
    fullPalletRetailPerLb: fullRetail,
    underPalletRetailPerLb: underRetail,
    stumpRetailPerSpool: parsed.stumpPerSpool != null ? Math.round(retailFromCost(parsed.stumpPerSpool, margin) * 100) / 100 : null,
    boxRetailPer100lb: parsed.boxPer100lb != null ? Math.round(retailFromCost(parsed.boxPer100lb, margin) * 100) / 100 : null,
    skuRetailOverrides,
  };
}

export function computePublishedRetailFromSubmission(submission: VendorPriceSubmission, margin = DEFAULT_MARGIN): ComputedRetail {
  return computeRetailFromCosts(
    {
      fullPalletPerLb: submission.parsed_full_pallet_per_lb,
      underPalletPerLb: submission.parsed_under_pallet_per_lb,
      stumpPerSpool: submission.parsed_stump_per_spool,
      boxPer100lb: submission.parsed_box_per_100lb,
      skuOverrides: submission.parsed_sku_overrides as Record<string, SkuCostOverride>,
    },
    margin
  );
}

export function comparisonRowsForMargin(parsed: ParsedVendorRates, margin = DEFAULT_MARGIN): RetailComparisonRow[] {
  const previous = getActiveRetailSnapshot();
  const next = computeRetailFromCosts(parsed, margin);
  return WIRE_CATALOG.map((product) => {
    applyRetailSnapshot(previous);
    const oldQuote = retailQuoteForSku(product, 1);
    applyRetailSnapshot({
      underPalletRetailPerLb: next.underPalletRetailPerLb,
      fullPalletRetailPerLb: next.fullPalletRetailPerLb,
      stumpRetailPerSpool: next.stumpRetailPerSpool,
      boxRetailPer100lb: next.boxRetailPer100lb,
      skuOverrides: next.skuRetailOverrides,
      source: "published",
      effectiveDate: parsed.effectiveDate,
    });
    const newQuote = retailQuoteForSku(product, 1);
    applyRetailSnapshot(previous);
    return {
      sku: product.sku,
      oldBundle: formatUsdFromCents(oldQuote.underPalletUnitCents),
      newBundle: formatUsdFromCents(newQuote.underPalletUnitCents),
      oldPallet: oldQuote.fullPalletTotalCents != null ? formatUsdFromCents(oldQuote.fullPalletTotalCents) : null,
      newPallet: newQuote.fullPalletTotalCents != null ? formatUsdFromCents(newQuote.fullPalletTotalCents) : null,
    };
  });
}

async function previousBaseline() {
  const last = await latestApprovedVendorCosts();
  if (last) {
    return {
      fullPalletPerLb: last.parsed_full_pallet_per_lb,
      underPalletPerLb: last.parsed_under_pallet_per_lb,
    };
  }
  const inferred = currentVendorBaseline();
  return { fullPalletPerLb: inferred.full, underPalletPerLb: inferred.under };
}

export async function createPendingSubmission(input: {
  vendor: VendorProfile;
  source: SubmissionSource;
  senderEmail?: string | null;
  subject?: string | null;
  text?: string | null;
  notes?: string | null;
  parsed: ParsedVendorRates;
  meta?: SubmissionNotesMeta;
}): Promise<VendorPriceSubmission> {
  await ensurePublishedRetailRates();
  const previous = await previousBaseline();
  const resolved = resolveParsedRates(input.parsed, previous);
  const match = skuMatchSummary(resolved);
  const meta: SubmissionNotesMeta = {
    sourceFilename: input.meta?.sourceFilename ?? null,
    spreadsheetAttached: Boolean(input.meta?.spreadsheetAttached),
    parseError: input.meta?.parseError ?? null,
    skuMatched: match.matched,
    catalogSkuCount: match.catalog,
    unmatchedSkus: match.unmatchedCatalog,
    vendorNotes: input.notes ?? input.meta?.vendorNotes ?? null,
  };
  const flags = validateParsedRates(resolved, previous, meta);
  return insertSubmission({
    vendor_id: input.vendor.id,
    source: input.source,
    sender_email: input.senderEmail ?? null,
    effective_date: resolved.effectiveDate,
    raw_subject: input.subject ?? null,
    raw_text: input.text ?? input.notes ?? null,
    parsed_full_pallet_per_lb: resolved.fullPalletPerLb,
    parsed_under_pallet_per_lb: resolved.underPalletPerLb,
    parsed_stump_per_spool: resolved.stumpPerSpool,
    parsed_box_per_100lb: resolved.boxPer100lb,
    parsed_sku_overrides: resolved.skuOverrides,
    validation_flags: flags,
    status: "pending_approval",
    notes: encodeSubmissionNotes(meta),
  });
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function notifyJasonOfSubmission(
  submission: VendorPriceSubmission,
  vendor: VendorProfile,
  vendorEmail?: VendorEmailOutcome | null
): Promise<void> {
  await ensurePublishedRetailRates();
  const parsed: ParsedVendorRates = {
    fullPalletPerLb: submission.parsed_full_pallet_per_lb,
    underPalletPerLb: submission.parsed_under_pallet_per_lb,
    stumpPerSpool: submission.parsed_stump_per_spool,
    boxPer100lb: submission.parsed_box_per_100lb,
    cwtIncrease: null,
    effectiveDate: submission.effective_date,
    skuOverrides: (submission.parsed_sku_overrides || {}) as Record<string, SkuCostOverride>,
    notes: [],
  };
  const flags = Array.isArray(submission.validation_flags) ? (submission.validation_flags as ValidationFlag[]) : [];
  const meta = decodeSubmissionNotes(submission.notes);
  const match = skuMatchSummary(parsed);
  const token = createAdminPricingToken({
    submissionId: submission.id,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
  });
  const reviewUrl = token
    ? `${getSiteBaseUrl()}/admin/pricing?submission=${submission.id}&token=${encodeURIComponent(token)}`
    : `${getSiteBaseUrl()}/admin/pricing?submission=${submission.id}`;

  const sourceLabel = submission.source === "email" ? "Email" : submission.source === "magic_link" ? "Magic Link" : "Admin";
  const flagHtml = flags.length
    ? `<ul>${flags.map((f) => `<li>${escapeHtml(f.message)}</li>`).join("")}</ul>`
    : "<p>No validation flags.</p>";
  const vendorEmailSummary = vendorEmail
    ? vendorEmail.kind === "skipped"
      ? `Vendor email: not sent${vendorEmail.skipReason ? ` (${vendorEmail.skipReason})` : ""}.`
      : vendorEmail.sent
        ? `Vendor email: ${vendorEmail.kind === "confirmation" ? "confirmation" : "clarifying questions"} sent to ${vendorEmail.to}.`
        : `Vendor email: ${vendorEmail.kind === "confirmation" ? "confirmation" : "clarifying questions"} could not be sent to ${vendorEmail.to}.`
    : null;
  const vendorQuestionsHtml = vendorEmail?.questions.length
    ? `<p><strong>Vendor clarifying questions</strong></p><ul>${vendorEmail.questions.map((q) => `<li>${escapeHtml(q)}</li>`).join("")}</ul>`
    : "";
  const unmatched = match.unmatchedCatalog.length
    ? `Unmatched catalog SKUs: ${match.unmatchedCatalog.slice(0, 12).join(", ")}${match.unmatchedCatalog.length > 12 ? "…" : ""}`
    : "Every catalog SKU matched.";
  const skuLine = `${match.matched} of ${match.catalog} catalog SKUs matched`;
  const costLine = [
    parsed.fullPalletPerLb != null ? `full pallet $${parsed.fullPalletPerLb.toFixed(2)}/lb` : "full pallet —",
    parsed.underPalletPerLb != null ? `under pallet $${parsed.underPalletPerLb.toFixed(2)}/lb` : "under pallet —",
    parsed.boxPer100lb != null ? `100 lb box $${parsed.boxPer100lb.toFixed(2)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const html = wrapEmailHtml(
    "Vendor pricing ready for approval",
    `<p style="margin:0 0 16px;"><img src="${getSiteBaseUrl()}/bandit-circle.png" alt="Bandit" width="56" height="56" style="border-radius:999px;display:block;" /></p>
     <p>A ${sourceLabel.toLowerCase()} price update is waiting in the approval queue.</p>
     <p><strong>Vendor:</strong> ${escapeHtml(vendor.vendor_name)}${vendor.contact_name ? ` · ${escapeHtml(vendor.contact_name)}` : ""}<br/>
     <strong>Source file:</strong> ${escapeHtml(meta.sourceFilename || "email body")}<br/>
     <strong>Effective date:</strong> ${escapeHtml(submission.effective_date ?? "today")}<br/>
     <strong>SKU match:</strong> ${escapeHtml(skuLine)}<br/>
     <strong>Parsed vendor cost:</strong> ${escapeHtml(costLine)}</p>
     <p>${escapeHtml(unmatched)}</p>
     <p><strong>Flags</strong></p>
     ${flagHtml}
     ${vendorEmailSummary ? `<p>${escapeHtml(vendorEmailSummary)}</p>` : ""}
     ${vendorQuestionsHtml}
     <p><a href="${reviewUrl}" style="display:inline-block;background:#16A34A;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;">Review and approve</a></p>`
  );

  const text = [
    `Vendor pricing ready for approval (${sourceLabel})`,
    `Vendor: ${vendor.vendor_name}`,
    `Source file: ${meta.sourceFilename || "email body"}`,
    `Effective date: ${submission.effective_date ?? "today"}`,
    `SKU match: ${skuLine}`,
    `Parsed vendor cost: ${costLine}`,
    unmatched,
    flags.length ? `Flags: ${flags.map((f) => f.message).join("; ")}` : "Flags: none",
    vendorEmailSummary,
    vendorEmail?.questions.length ? `Vendor questions: ${vendorEmail.questions.join(" | ")}` : null,
    reviewUrl,
  ]
    .filter(Boolean)
    .join("\n");

  await sendPricingEmail({
    to: orderNotifyEmail(),
    subject: `Approve vendor pricing · ${submission.effective_date ?? "pending"}`,
    html,
    text,
    tags: ["vendor-pricing"],
  });
}

function parsedFromSubmission(submission: VendorPriceSubmission, detectedEffectiveDate: string | null): ParsedVendorRates {
  return {
    fullPalletPerLb: submission.parsed_full_pallet_per_lb,
    underPalletPerLb: submission.parsed_under_pallet_per_lb,
    stumpPerSpool: submission.parsed_stump_per_spool,
    boxPer100lb: submission.parsed_box_per_100lb,
    cwtIncrease: null,
    effectiveDate: detectedEffectiveDate,
    skuOverrides: (submission.parsed_sku_overrides || {}) as Record<string, SkuCostOverride>,
    notes: [],
  };
}

async function sendVendorInboundReply(input: {
  vendor: VendorProfile;
  senderEmail: string;
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
  headers?: InboundMailHeaders;
  submission: VendorPriceSubmission;
  detectedEffectiveDate: string | null;
  skipVendorReply?: boolean;
}): Promise<VendorEmailOutcome> {
  const to = extractEmailAddress(input.senderEmail);
  const skipReason = input.skipVendorReply
    ? "Replay skipped vendor auto-reply."
    : vendorAutoReplySkipReason({ senderEmail: to, headers: input.headers });
  const flags = Array.isArray(input.submission.validation_flags)
    ? (input.submission.validation_flags as ValidationFlag[])
    : [];
  const review = reviewVendorParse({
    subject: input.subject,
    text: looksLikeRawMime(input.text) ? "" : input.text,
    attachments: input.attachments,
    parsed: parsedFromSubmission(input.submission, input.detectedEffectiveDate),
    flags,
  });
  const errorFlags = flags.filter((flag) => flag.severity === "error");
  const disposition = errorFlags.length ? (review.items.length ? "partial" : "empty") : review.disposition;

  if (skipReason) {
    return { kind: "skipped", sent: false, to, skipReason, questions: review.questions };
  }

  const payload =
    disposition === "clean"
      ? buildVendorConfirmationEmail({ vendor: input.vendor, to, subject: input.subject, review })
      : buildVendorClarifyingEmail({
          vendor: input.vendor,
          to,
          subject: input.subject,
          review: {
            ...review,
            disposition,
            questions: review.questions.length
              ? review.questions
              : errorFlags.map((flag) => flag.message),
          },
        });
  const result = await sendPricingEmail(payload);
  return {
    kind: disposition === "clean" ? "confirmation" : "clarifying",
    sent: result.ok,
    to,
    skipReason: result.ok ? null : result.error || "Vendor email failed.",
    questions: disposition === "clean" ? [] : review.questions,
  };
}

function spreadsheetAttachmentCount(attachments: AttachmentInput[] | undefined): number {
  return (attachments ?? []).filter((attachment) => {
    const name = (attachment.filename || "").toLowerCase();
    const type = (attachment.contentType || "").toLowerCase();
    return name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".csv") || type.includes("spreadsheet") || type.includes("excel") || type.includes("csv");
  }).length;
}

export async function ingestInboundEmail(input: {
  senderEmail: string;
  subject?: string | null;
  text?: string | null;
  attachments?: AttachmentInput[];
  headers?: InboundMailHeaders;
  skipVendorReply?: boolean;
}): Promise<
  | { ok: true; submission: VendorPriceSubmission; submissions: VendorPriceSubmission[] }
  | { ok: false; status: number; error: string }
> {
  const senderEmail = extractEmailAddress(input.senderEmail);
  const vendor = await findVendorByEmail(senderEmail);
  if (!vendor) return { ok: false, status: 403, error: "Sender is not an allowed vendor address." };

  let subject = input.subject;
  let text = input.text;
  const attachments = [...(input.attachments ?? [])];
  if (looksLikeRawMime(text)) {
    const extracted = parseInboundMime(text || "");
    if (extracted.subject && !subject) subject = extracted.subject;
    text = extracted.text || "";
    for (const file of extracted.attachments) {
      attachments.push(file);
    }
  }

  const units = parseVendorEmailUnits({
    subject,
    text,
    attachments,
  });
  const expectedSheets = spreadsheetAttachmentCount(attachments);
  const parsedSheets = units.filter((unit) => unit.spreadsheet).length;
  const submissions: VendorPriceSubmission[] = [];

  for (const unit of units) {
    const extraFlags: ValidationFlag[] = [];
    if (expectedSheets > 0 && parsedSheets !== expectedSheets && units.length === 1) {
      extraFlags.push({
        code: "attachment_count_mismatch",
        message: `Expected ${expectedSheets} spreadsheet attachment${expectedSheets === 1 ? "" : "s"} but parsed ${parsedSheets}.`,
        severity: "error",
      });
    }
    const submission = await createPendingSubmission({
      vendor,
      source: "email",
      senderEmail,
      subject,
      text: text,
      parsed: unit.parsed,
      meta: {
        sourceFilename: unit.sourceFilename,
        spreadsheetAttached: unit.spreadsheet,
        parseError: unit.parseError,
      },
    });
    if (extraFlags.length) {
      const flags = [...((submission.validation_flags as ValidationFlag[]) || []), ...extraFlags];
      submissions.push(await updateSubmission(submission.id, { validation_flags: flags }));
    } else {
      submissions.push(submission);
    }
  }

  const primary = submissions[0];
  const combinedFlags = submissions.flatMap((row) =>
    Array.isArray(row.validation_flags) ? (row.validation_flags as ValidationFlag[]) : []
  );
  const vendorEmail = await sendVendorInboundReply({
    vendor,
    senderEmail,
    subject,
    text,
    attachments,
    headers: input.headers,
    submission: { ...primary, validation_flags: combinedFlags },
    detectedEffectiveDate: units[0]?.parsed.effectiveDate ?? primary.effective_date,
    skipVendorReply: input.skipVendorReply,
  });
  for (const submission of submissions) {
    await notifyJasonOfSubmission(submission, vendor, vendorEmail);
  }
  return { ok: true, submission: primary, submissions };
}

export async function ingestVendorPortalSubmission(input: {
  vendor: VendorProfile;
  senderEmail: string;
  fullPalletPerLb?: number | null;
  underPalletPerLb?: number | null;
  stumpPerSpool?: number | null;
  boxPer100lb?: number | null;
  effectiveDate?: string | null;
  notes?: string | null;
  attachments?: AttachmentInput[];
}): Promise<VendorPriceSubmission> {
  const fromFiles = parseVendorSubmission({ attachments: input.attachments, text: input.notes });
  const parsed: ParsedVendorRates = {
    ...fromFiles,
    fullPalletPerLb: input.fullPalletPerLb ?? fromFiles.fullPalletPerLb,
    underPalletPerLb: input.underPalletPerLb ?? fromFiles.underPalletPerLb,
    stumpPerSpool: input.stumpPerSpool ?? fromFiles.stumpPerSpool,
    boxPer100lb: input.boxPer100lb ?? fromFiles.boxPer100lb,
    effectiveDate: input.effectiveDate || fromFiles.effectiveDate,
  };
  const submission = await createPendingSubmission({
    vendor: input.vendor,
    source: "magic_link",
    senderEmail: input.senderEmail,
    text: input.notes,
    notes: input.notes,
    parsed,
    meta: {
      sourceFilename: input.attachments?.[0]?.filename ?? null,
      spreadsheetAttached: Boolean(input.attachments?.length),
    },
  });
  await notifyJasonOfSubmission(submission, input.vendor);
  return submission;
}

export async function decideSubmission(input: {
  submissionId: string;
  decision: "approve" | "reject";
  margin?: number;
  reviewedBy?: string;
}): Promise<VendorPriceSubmission> {
  const submission = await getSubmission(input.submissionId);
  if (!submission) throw new Error("Submission not found.");
  if (submission.status !== "pending_approval" && submission.status !== "scheduled") {
    throw new Error("This submission is no longer pending.");
  }

  if (input.decision === "reject") {
    return updateSubmission(submission.id, {
      status: "rejected",
      reviewed_by: input.reviewedBy ?? "jason",
      reviewed_at: new Date().toISOString(),
    });
  }

  const blocked = submissionApprovalBlockReason(submission);
  if (blocked) {
    throw new Error(`Cannot approve this submission: ${blocked}`);
  }

  const margin = input.margin ?? DEFAULT_MARGIN;
  const published = computePublishedRetailFromSubmission(submission, margin);
  const effective = submission.effective_date || todayIso();
  await insertPublishedRetail({
    effective_date: effective,
    default_margin: published.defaultMargin,
    full_pallet_retail_per_lb: published.fullPalletRetailPerLb,
    under_pallet_retail_per_lb: published.underPalletRetailPerLb,
    stump_retail_per_spool: published.stumpRetailPerSpool,
    box_retail_per_100lb: published.boxRetailPer100lb,
    sku_retail_overrides: published.skuRetailOverrides,
    source_submission_id: submission.id,
  });
  invalidatePublishedRetailCache();
  const status = effective > todayIso() ? "scheduled" : "published";
  return updateSubmission(submission.id, {
    status,
    reviewed_by: input.reviewedBy ?? "jason",
    reviewed_at: new Date().toISOString(),
  });
}

export async function adminQueuePayload() {
  await ensurePublishedRetailRates();
  const pending = await listSubmissions(["pending_approval", "scheduled"]);
  const items = [];
  for (const submission of pending) {
    const vendor = submission.vendor_id ? await getVendorProfile(submission.vendor_id) : null;
    const parsed: ParsedVendorRates = {
      fullPalletPerLb: submission.parsed_full_pallet_per_lb,
      underPalletPerLb: submission.parsed_under_pallet_per_lb,
      stumpPerSpool: submission.parsed_stump_per_spool,
      boxPer100lb: submission.parsed_box_per_100lb,
      cwtIncrease: null,
      effectiveDate: submission.effective_date,
      skuOverrides: (submission.parsed_sku_overrides || {}) as Record<string, SkuCostOverride>,
      notes: [],
    };
    const meta = decodeSubmissionNotes(submission.notes);
    const match = skuMatchSummary(parsed);
    items.push({
      id: submission.id,
      vendorName: vendor?.vendor_name ?? "Unknown vendor",
      contactName: vendor?.contact_name ?? null,
      source: submission.source === "email" ? "Email" : submission.source === "magic_link" ? "Magic Link" : "Admin",
      senderEmail: submission.sender_email,
      sourceFilename: meta.sourceFilename ?? null,
      effectiveDate: submission.effective_date,
      status: submission.status,
      flags: submission.validation_flags,
      skuMatched: match.matched,
      catalogSkuCount: match.catalog,
      unmatchedSkus: match.unmatchedCatalog,
      approvalBlockedReason: submissionApprovalBlockReason(submission),
      parsed: {
        fullPalletPerLb: submission.parsed_full_pallet_per_lb,
        underPalletPerLb: submission.parsed_under_pallet_per_lb,
        stumpPerSpool: submission.parsed_stump_per_spool,
        boxPer100lb: submission.parsed_box_per_100lb,
      },
      comparison: comparisonRowsForMargin(parsed, DEFAULT_MARGIN),
      createdAt: submission.created_at,
    });
  }
  return items;
}

export function publicSubmissionAck(submission: VendorPriceSubmission) {
  return {
    ok: true as const,
    id: submission.id,
    status: submission.status,
    effectiveDate: submission.effective_date,
  };
}
