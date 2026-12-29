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
import { getActiveRetailSnapshot, getFallbackRetailSnapshot, type PublishedRetailSnapshot } from "@/lib/pricing";
import { getWireSku, WIRE_CATALOG } from "@/lib/wire-catalog";
import { lookupSkuRecord, resolveBanditSku } from "@/lib/bandit-sku";
import { todayInChicago } from "@/lib/chicago-date";
import {
  applyCwtIncrease,
  comparisonRowsForMargin as comparisonRowsForMarginMath,
  computeRetailFromCosts as computeRetailFromCostsMath,
  DEFAULT_MARGIN,
  retailFromCost,
  roundRetailRate,
  type ComputedRetail,
  type RetailComparisonRow,
} from "@/lib/vendor-pricing-math";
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
  getActivePublishedRetail,
  getSubmission,
  getVendorProfile,
  insertPublishedRetail,
  insertSubmission,
  latestApprovedVendorCosts,
  listPublishedRetail,
  listSubmissions,
  updateSubmission,
  type SubmissionSource,
  type VendorPriceSubmission,
  type VendorProfile,
} from "@/lib/vendor-pricing-store";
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

export { DEFAULT_MARGIN, retailFromCost, roundRetailRate, applyCwtIncrease };
export type { ComputedRetail, RetailComparisonRow };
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

export type SubmissionNotesMeta = {
  sourceFilename?: string | null;
  spreadsheetAttached?: boolean;
  parseError?: string | null;
  skuMatched?: number;
  catalogSkuCount?: number;
  unmatchedSkus?: string[];
  vendorNotes?: string | null;
};

function todayIso(): string {
  return todayInChicago();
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
  const genericOnly = (next.genericRows?.length ?? 0) > 0 && !Object.keys(next.skuOverrides).length;
  if (!genericOnly && next.fullPalletPerLb == null && next.cwtIncrease != null && baseFull != null) {
    next.fullPalletPerLb = applyCwtIncrease(baseFull, next.cwtIncrease);
  }
  if (!genericOnly && next.underPalletPerLb == null && next.cwtIncrease != null && baseUnder != null) {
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
  const genericCount = parsed.genericRows?.length ?? 0;
  if (parsed.fullPalletPerLb == null && parsed.underPalletPerLb == null && !Object.keys(parsed.skuOverrides).length && genericCount === 0) {
    flags.push({ code: "missing_rates", message: "No full-pallet or under-pallet rate was found.", severity: "error" });
  }
  if (context?.parseError) {
    flags.push({
      code: "attachment_parse_failed",
      message: `Attached spreadsheet failed to parse: ${context.parseError}`,
      severity: "error",
    });
  }
  if (context?.spreadsheetAttached && Object.keys(parsed.skuOverrides).length === 0 && genericCount === 0) {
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
    const missing = [...catalogSkus].filter((sku) => lookupSkuRecord(parsed.skuOverrides, sku) == null);
    const unknown = overrideSkus.filter((sku) => !catalogSkus.has(resolveBanditSku(sku) ?? sku));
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
      const row = lookupSkuRecord(parsed.skuOverrides, sku);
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
  const genericCount = Array.isArray(submission.parsed_line_items) ? submission.parsed_line_items.length : 0;
  const packagingCount = Array.isArray(submission.packaging_specs) ? submission.packaging_specs.length : 0;
  const hasPortalExtras =
    packagingCount > 0 ||
    Boolean(submission.warehouse_zips?.length) ||
    Boolean(submission.uploaded_file_url) ||
    Boolean(submission.confirm_on_file);
  if (meta.spreadsheetAttached && skuCount === 0 && genericCount === 0 && !hasPortalExtras) {
    return "Zero SKUs were parsed from the attached spreadsheet.";
  }
  if (
    submission.parsed_full_pallet_per_lb == null &&
    submission.parsed_under_pallet_per_lb == null &&
    skuCount === 0 &&
    genericCount === 0 &&
    !hasPortalExtras
  ) {
    return "Parsed vendor costs are missing.";
  }
  if (meta.parseError && !hasPortalExtras) {
    return `Attached spreadsheet failed to parse: ${meta.parseError}`;
  }
  return null;
}

export function computeRetailFromCosts(
  parsed: {
    fullPalletPerLb: number | null;
    underPalletPerLb: number | null;
    stumpPerSpool: number | null;
    boxPer100lb: number | null;
    skuOverrides?: Record<string, SkuCostOverride>;
  },
  margin = DEFAULT_MARGIN,
  snapshot: PublishedRetailSnapshot = getActiveRetailSnapshot()
): ComputedRetail {
  return computeRetailFromCostsMath(parsed, margin, snapshot);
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

export function comparisonRowsForMargin(
  parsed: ParsedVendorRates,
  margin = DEFAULT_MARGIN,
  previous: PublishedRetailSnapshot = getActiveRetailSnapshot()
): RetailComparisonRow[] {
  return comparisonRowsForMarginMath(parsed, margin, previous);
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
    parsed_line_items: resolved.genericRows ?? [],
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
  const reviewUrl = `${getSiteBaseUrl()}/admin/pricing?submission=${submission.id}`;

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
  if (submission.status !== "pending_approval") {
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

  const skuCount = Object.keys(submission.parsed_sku_overrides || {}).length;
  const genericCount = Array.isArray(submission.parsed_line_items) ? submission.parsed_line_items.length : 0;
  const canPublishRetail =
    skuCount > 0 ||
    ((submission.parsed_full_pallet_per_lb != null || submission.parsed_under_pallet_per_lb != null) && genericCount === 0);

  if (!canPublishRetail && genericCount > 0) {
    const { saveVendorSkuPrices, ensureVendorByName } = await import("@/lib/vendor-sku-prices-store");
    const vendor = submission.vendor_id ? await getVendorProfile(submission.vendor_id) : null;
    const canonical = await ensureVendorByName(vendor?.vendor_name || "Wire vendor", vendor?.contact_name);
    await saveVendorSkuPrices({
      vendorId: canonical.id,
      rows: submission.parsed_line_items as import("@/lib/vendor-price-sheet").NormalizedVendorPriceRow[],
      mapping: { sheets: [] },
      sourceFilename: decodeSubmissionNotes(submission.notes).sourceFilename ?? null,
      sourceKind: submission.source === "email" ? "email" : submission.source === "magic_link" ? "magic_link" : "admin_upload",
      effectiveDate: submission.effective_date,
      status: "active",
    });
    return updateSubmission(submission.id, {
      status: "approved",
      reviewed_by: input.reviewedBy ?? "jason",
      reviewed_at: new Date().toISOString(),
    });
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
        skuOverrides: parsed.skuOverrides,
        genericRowCount: Array.isArray(submission.parsed_line_items) ? submission.parsed_line_items.length : 0,
      },
      publishRetailOnApprove:
        Object.keys(parsed.skuOverrides).length > 0 ||
        submission.parsed_full_pallet_per_lb != null ||
        submission.parsed_under_pallet_per_lb != null,
      comparison: comparisonRowsForMargin(parsed, DEFAULT_MARGIN),
      createdAt: submission.created_at,
    });
  }
  return items;
}

function snapshotFromPublishedRow(row: {
  under_pallet_retail_per_lb: number;
  full_pallet_retail_per_lb: number;
  stump_retail_per_spool: number | null;
  box_retail_per_100lb: number | null;
  sku_retail_overrides: Record<string, unknown>;
  effective_date: string;
}): PublishedRetailSnapshot {
  const skuOverrides: PublishedRetailSnapshot["skuOverrides"] = {};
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

export async function adminPricingStatus() {
  const today = todayIso();
  const published = await listPublishedRetail();
  const activeRow = await getActivePublishedRetail(today);
  const live = activeRow
    ? snapshotFromPublishedRow(activeRow)
    : { ...getFallbackRetailSnapshot(), source: "fallback" as const, effectiveDate: null };
  const scheduled = published
    .filter((row) => row.effective_date > today)
    .map((row) => ({
      effectiveDate: row.effective_date,
      publishedAt: row.published_at,
      underPalletRetailPerLb: Number(row.under_pallet_retail_per_lb),
      fullPalletRetailPerLb: Number(row.full_pallet_retail_per_lb),
      label: `Approved – scheduled for ${row.effective_date}`,
    }));
  return {
    today,
    timeZone: "America/Chicago",
    live: {
      source: live.source,
      sourceLabel: live.source === "published" ? "Currently Active Live Pricing" : "Fallback",
      effectiveDate: live.effectiveDate,
      underPalletRetailPerLb: live.underPalletRetailPerLb,
      fullPalletRetailPerLb: live.fullPalletRetailPerLb,
      snapshot: live,
    },
    scheduled,
    publishedRowCount: published.length,
  };
}

export function publicSubmissionAck(submission: VendorPriceSubmission) {
  return {
    ok: true as const,
    id: submission.id,
    status: submission.status,
    effectiveDate: submission.effective_date,
  };
}
