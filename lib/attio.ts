/**
 * Fault-tolerant Attio v2 REST client for Bandit Wire order and lead sync.
 *
 * Uses standard objects: companies, people, notes, and deals.
 * Missing ATTIO_API_KEY or any Attio API failure is logged and skipped so
 * checkout, quote submission, e-sign, admin actions, and Stripe webhooks
 * never fail because of CRM sync.
 */

import { formatTaxExemptionStatus, type TaxExemptionDetails } from "./tax-exemption";

export const ATTIO_API_BASE = "https://api.attio.com/v2";

export const FREEMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "ymail.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "msn.com",
  "icloud.com",
  "me.com",
  "mac.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
  "pm.me",
  "mail.com",
  "gmx.com",
  "gmx.net",
  "zoho.com",
  "yandex.com",
  "fastmail.com",
  "tutanota.com",
  "tuta.io",
  "hey.com",
]);

export type AttioPersonInput = {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  companyRecordId?: string | null;
};

export type AttioCompanyMatch =
  | { strategy: "domain"; domain: string; name?: string }
  | { strategy: "name"; name: string }
  | { strategy: "skip" };

export type AttioOrderNoteInput = {
  orderType: string;
  cadence?: string | null;
  items: string;
  skus?: string | null;
  quantity?: string | null;
  bundleTier?: string | null;
  totalAmount?: string | null;
  shippingCity?: string | null;
  shippingState?: string | null;
  checkoutSessionId?: string | null;
  subscriptionId?: string | null;
  taxExemption: TaxExemptionDetails;
  customerName?: string | null;
  customerEmail?: string | null;
  companyName?: string | null;
};

export type AttioQuoteNoteInput = {
  formType?: string | null;
  balerType?: string | null;
  wireSpecs?: string | null;
  quantity?: string | null;
  notes?: string | null;
  taxExemption: TaxExemptionDetails;
  customerName?: string | null;
  customerEmail?: string | null;
  companyName?: string | null;
  phone?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  access?: string | null;
  conversationId?: string | null;
};

export type AttioSyncResult = {
  skipped: boolean;
  personId: string | null;
  companyId: string | null;
  noteIds: string[];
};

export type AttioDealStage = {
  id: string;
  title: string;
  celebrationEnabled?: boolean;
};

export type AttioDealIntent = "inbound" | "quoted" | "signed" | "won";

export type AttioDealNoteEvent = "sales_order_signed" | "paid" | "shipped" | "delivered";

export type AttioDealOrderInput = {
  orderId: string;
  salesOrderNumber?: string | null;
  companyName?: string | null;
  customerName?: string | null;
  email?: string | null;
  phone?: string | null;
  productSubtotal?: number | null;
  deliveredTotalCents?: number | null;
  opsStatus?: string | null;
  attioDealId?: string | null;
  signerName?: string | null;
  signerTitle?: string | null;
  carrierName?: string | null;
  proBolNumber?: string | null;
  noteEvent?: AttioDealNoteEvent | null;
};

export type AttioDealSyncResult = AttioSyncResult & {
  dealId: string | null;
  stage: string | null;
};

type AttioRecordResponse = {
  data?: {
    id?: {
      record_id?: string;
    };
  };
};

type AttioQueryResponse = {
  data?: Array<{
    id?: {
      record_id?: string;
    };
  }>;
};

let missingKeyWarned = false;
let cachedDealStages: AttioDealStage[] | null = null;
let cachedDealOwner: string | null | undefined;

export function getAttioApiKey(): string | null {
  const key = process.env.ATTIO_API_KEY?.trim();
  return key ? key : null;
}

export function resetAttioMissingKeyWarning(): void {
  missingKeyWarned = false;
  cachedDealStages = null;
  cachedDealOwner = undefined;
}

export function emailDomain(email?: string | null): string | null {
  if (!email) return null;
  const at = email.lastIndexOf("@");
  if (at < 0) return null;
  const domain = email.slice(at + 1).trim().toLowerCase();
  return domain || null;
}

export function isFreemailDomain(domain?: string | null): boolean {
  if (!domain) return false;
  return FREEMAIL_DOMAINS.has(domain.trim().toLowerCase());
}

export function isFreemailEmail(email?: string | null): boolean {
  return isFreemailDomain(emailDomain(email));
}

export function splitPersonName(name?: string | null): {
  first_name: string;
  last_name: string;
  full_name: string;
} | null {
  const full = name?.trim();
  if (!full) return null;
  const parts = full.split(/\s+/);
  const first = parts[0] || full;
  const last = parts.length > 1 ? parts.slice(1).join(" ") : first;
  return { first_name: first, last_name: last, full_name: full };
}

export function resolveCompanyMatch(email?: string | null, companyName?: string | null): AttioCompanyMatch {
  const domain = emailDomain(email);
  const name = companyName?.trim() || "";
  if (domain && !isFreemailDomain(domain)) {
    return { strategy: "domain", domain, name: name || undefined };
  }
  if (name) return { strategy: "name", name };
  return { strategy: "skip" };
}

export function buildPersonValues(input: AttioPersonInput): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  const email = input.email?.trim().toLowerCase();
  if (email) values.email_addresses = [email];
  const name = splitPersonName(input.name);
  if (name) values.name = [name];
  const phone = input.phone?.trim();
  if (phone) {
    values.phone_numbers = [{ original_phone_number: phone, country_code: "US" }];
  }
  if (input.companyRecordId) {
    values.company = [{ target_object: "companies", target_record_id: input.companyRecordId }];
  }
  return values;
}

export function buildCompanyValues(match: Exclude<AttioCompanyMatch, { strategy: "skip" }>): Record<string, unknown> {
  if (match.strategy === "domain") {
    const values: Record<string, unknown> = { domains: [match.domain] };
    if (match.name) values.name = match.name;
    return values;
  }
  return { name: match.name };
}

export function formatAttioMarkdownId(value?: string | null): string | null {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (!trimmed.includes("_")) return trimmed;
  const fence = trimmed.includes("`") ? "``" : "`";
  return `${fence}${trimmed}${fence}`;
}

export function buildOrderNoteTitle(input: AttioOrderNoteInput): string {
  return `Bandit Wire order — ${input.orderType}`;
}

export function buildOrderNoteContent(input: AttioOrderNoteInput): string {
  const shipping = [input.shippingCity, input.shippingState].filter(Boolean).join(", ") || "Not provided";
  const tax = formatTaxExemptionStatus(input.taxExemption);
  const checkoutSessionId = formatAttioMarkdownId(input.checkoutSessionId);
  const subscriptionId = formatAttioMarkdownId(input.subscriptionId);
  const taxExemptionId = formatAttioMarkdownId(input.taxExemption.taxExemptionId);
  const taxLabel =
    taxExemptionId && input.taxExemption.taxExemptionId && taxExemptionId !== input.taxExemption.taxExemptionId
      ? tax.replace(input.taxExemption.taxExemptionId, taxExemptionId)
      : tax;
  return [
    `# ${buildOrderNoteTitle(input)}`,
    "",
    `- **Order type:** ${input.orderType}`,
    input.cadence ? `- **Cadence:** ${input.cadence}` : null,
    `- **SKU(s):** ${input.skus || input.items || "Not provided"}`,
    `- **Items:** ${input.items || "Not provided"}`,
    input.quantity ? `- **Bundle quantity:** ${input.quantity}` : null,
    input.bundleTier ? `- **Bundle tier:** ${input.bundleTier}` : null,
    input.totalAmount ? `- **Total amount:** ${input.totalAmount}` : null,
    `- **Shipping city/state:** ${shipping}`,
    checkoutSessionId ? `- **Stripe Checkout Session:** ${checkoutSessionId}` : null,
    subscriptionId ? `- **Stripe Subscription:** ${subscriptionId}` : null,
    `- **Tax exemption:** ${taxLabel}`,
    input.customerName ? `- **Customer:** ${input.customerName}` : null,
    input.customerEmail ? `- **Email:** ${input.customerEmail}` : null,
    input.companyName ? `- **Company:** ${input.companyName}` : null,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildQuoteNoteTitle(input: AttioQuoteNoteInput): string {
  const kind = input.formType?.replace(/_/g, " ") || "quote request";
  return `Bandit Wire ${kind}`;
}

export function buildQuoteNoteContent(input: AttioQuoteNoteInput): string {
  const tax = formatTaxExemptionStatus(input.taxExemption);
  const taxExemptionId = formatAttioMarkdownId(input.taxExemption.taxExemptionId);
  const taxLabel =
    taxExemptionId && input.taxExemption.taxExemptionId && taxExemptionId !== input.taxExemption.taxExemptionId
      ? tax.replace(input.taxExemption.taxExemptionId, taxExemptionId)
      : tax;
  return [
    `# ${buildQuoteNoteTitle(input)}`,
    "",
    input.balerType ? `- **Baler type:** ${input.balerType}` : null,
    input.wireSpecs ? `- **Wire specs:** ${input.wireSpecs}` : null,
    input.quantity ? `- **Quantity:** ${input.quantity}` : null,
    input.notes ? `- **Notes:** ${input.notes}` : null,
    `- **Tax exemption:** ${taxLabel}`,
    input.customerName ? `- **Customer:** ${input.customerName}` : null,
    input.customerEmail ? `- **Email:** ${input.customerEmail}` : null,
    input.companyName ? `- **Company:** ${input.companyName}` : null,
    input.phone ? `- **Phone:** ${input.phone}` : null,
    input.city || input.state || input.zip
      ? `- **Location:** ${[input.city, input.state, input.zip].filter(Boolean).join(", ")}`
      : null,
    input.access ? `- **Access:** ${input.access}` : null,
    input.conversationId
      ? `- **Conversation:** ${formatAttioMarkdownId(input.conversationId) || input.conversationId}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

function warnMissingKeyOnce(): void {
  if (missingKeyWarned) return;
  missingKeyWarned = true;
  console.warn("ATTIO_API_KEY is not configured; skipping Attio CRM sync.");
}

async function attioFetch<T>(
  path: string,
  init: { method: string; body?: unknown }
): Promise<T | null> {
  const apiKey = getAttioApiKey();
  if (!apiKey) return null;

  try {
    const response = await fetch(`${ATTIO_API_BASE}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
    const payload = (await response.json().catch(() => ({}))) as T & { message?: string };
    if (!response.ok) {
      console.error("Attio API request failed", {
        path,
        status: response.status,
        message: payload?.message || response.statusText,
      });
      return null;
    }
    return payload;
  } catch (error) {
    console.error("Attio API request error", { path, error });
    return null;
  }
}

function recordIdFrom(payload: AttioRecordResponse | null): string | null {
  return payload?.data?.id?.record_id || null;
}

export async function upsertPerson(input: AttioPersonInput): Promise<string | null> {
  const email = input.email?.trim() || "";
  if (!email.includes("@")) return null;
  const payload = await attioFetch<AttioRecordResponse>(
    "/objects/people/records?matching_attribute=email_addresses",
    {
      method: "PUT",
      body: { data: { values: buildPersonValues({ ...input, email }) } },
    }
  );
  const id = recordIdFrom(payload);
  if (id || !input.phone) return id;

  // Retry without phone if Attio rejected the original number format.
  const retry = await attioFetch<AttioRecordResponse>(
    "/objects/people/records?matching_attribute=email_addresses",
    {
      method: "PUT",
      body: { data: { values: buildPersonValues({ ...input, email, phone: null }) } },
    }
  );
  return recordIdFrom(retry);
}

async function queryPeopleByPhone(phone: string): Promise<string[] | null> {
  const payload = await attioFetch<AttioQueryResponse>("/objects/people/records/query", {
    method: "POST",
    body: {
      filter: { phone_numbers: phone },
      limit: 2,
    },
  });
  if (!payload) return null;
  return (payload.data ?? [])
    .map((row) => row.id?.record_id)
    .filter((id): id is string => Boolean(id));
}

async function createPersonWithoutEmail(input: AttioPersonInput): Promise<string | null> {
  const values = buildPersonValues({ ...input, email: null });
  if (!values.phone_numbers && !values.name) return null;
  const payload = await attioFetch<AttioRecordResponse>("/objects/people/records", {
    method: "POST",
    body: { data: { values } },
  });
  const id = recordIdFrom(payload);
  if (id || !input.phone) return id;

  const retry = await attioFetch<AttioRecordResponse>("/objects/people/records", {
    method: "POST",
    body: { data: { values: buildPersonValues({ ...input, email: null, phone: null }) } },
  });
  return recordIdFrom(retry);
}

/**
 * Phone numbers are not unique in Attio, so this never upserts by phone.
 * Reuse a single exact phone match; create only when none exist; skip when
 * more than one person already has the number.
 */
export async function findOrCreatePersonByPhone(input: AttioPersonInput): Promise<string | null> {
  const phone = input.phone?.trim();
  if (!phone) return null;
  const matches = await queryPeopleByPhone(phone);
  if (!matches) return null;
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    console.warn("Attio phone lookup matched multiple people; skipping person create", { phone });
    return null;
  }
  return createPersonWithoutEmail(input);
}

async function queryCompanyByName(name: string): Promise<string | null> {
  const payload = await attioFetch<AttioQueryResponse>("/objects/companies/records/query", {
    method: "POST",
    body: { filter: { name }, limit: 1 },
  });
  return payload?.data?.[0]?.id?.record_id || null;
}

async function createCompanyByName(name: string): Promise<string | null> {
  const payload = await attioFetch<AttioRecordResponse>("/objects/companies/records", {
    method: "POST",
    body: { data: { values: { name } } },
  });
  return recordIdFrom(payload);
}

export async function upsertCompany(email?: string | null, companyName?: string | null): Promise<string | null> {
  const match = resolveCompanyMatch(email, companyName);
  if (match.strategy === "skip") return null;

  if (match.strategy === "domain") {
    const payload = await attioFetch<AttioRecordResponse>(
      "/objects/companies/records?matching_attribute=domains",
      {
        method: "PUT",
        body: { data: { values: buildCompanyValues(match) } },
      }
    );
    return recordIdFrom(payload);
  }

  const existing = await queryCompanyByName(match.name);
  if (existing) return existing;
  return createCompanyByName(match.name);
}

export async function createNote(input: {
  parentObject: "people" | "companies" | "deals";
  parentRecordId: string;
  title: string;
  content: string;
}): Promise<string | null> {
  const payload = await attioFetch<{ data?: { id?: { note_id?: string } } }>("/notes", {
    method: "POST",
    body: {
      data: {
        parent_object: input.parentObject,
        parent_record_id: input.parentRecordId,
        title: input.title,
        format: "markdown",
        content: input.content,
      },
    },
  });
  return payload?.data?.id?.note_id || null;
}

async function attachNotes(input: {
  personId: string | null;
  companyId: string | null;
  title: string;
  content: string;
}): Promise<string[]> {
  const noteIds: string[] = [];
  if (input.companyId) {
    const id = await createNote({
      parentObject: "companies",
      parentRecordId: input.companyId,
      title: input.title,
      content: input.content,
    });
    if (id) noteIds.push(id);
  }
  if (input.personId) {
    const id = await createNote({
      parentObject: "people",
      parentRecordId: input.personId,
      title: input.title,
      content: input.content,
    });
    if (id) noteIds.push(id);
  }
  return noteIds;
}

async function syncPersonAndCompany(input: {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  companyName?: string | null;
}): Promise<{ personId: string | null; companyId: string | null }> {
  const companyId = await upsertCompany(input.email, input.companyName);
  const email = input.email?.trim() || "";
  const personId = email
    ? await upsertPerson({
        email,
        name: input.name,
        phone: input.phone,
        companyRecordId: companyId,
      })
    : await findOrCreatePersonByPhone({
        name: input.name,
        phone: input.phone,
        companyRecordId: companyId,
      });
  return { personId, companyId };
}

export async function syncOrderToAttio(input: {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  companyName?: string | null;
  note: AttioOrderNoteInput;
}): Promise<AttioSyncResult> {
  if (!getAttioApiKey()) {
    warnMissingKeyOnce();
    return { skipped: true, personId: null, companyId: null, noteIds: [] };
  }

  try {
    const { personId, companyId } = await syncPersonAndCompany(input);
    const noteIds = await attachNotes({
      personId,
      companyId,
      title: buildOrderNoteTitle(input.note),
      content: buildOrderNoteContent(input.note),
    });
    return { skipped: false, personId, companyId, noteIds };
  } catch (error) {
    console.error("Attio order sync failed", error);
    return { skipped: false, personId: null, companyId: null, noteIds: [] };
  }
}

export async function syncLeadToAttio(input: {
  email?: string | null;
  name?: string | null;
  phone?: string | null;
  companyName?: string | null;
  note: AttioQuoteNoteInput;
}): Promise<AttioSyncResult> {
  if (!getAttioApiKey()) {
    warnMissingKeyOnce();
    return { skipped: true, personId: null, companyId: null, noteIds: [] };
  }

  try {
    const { personId, companyId } = await syncPersonAndCompany(input);
    const noteIds = await attachNotes({
      personId,
      companyId,
      title: buildQuoteNoteTitle(input.note),
      content: buildQuoteNoteContent(input.note),
    });
    return { skipped: false, personId, companyId, noteIds };
  } catch (error) {
    console.error("Attio lead sync failed", error);
    return { skipped: false, personId: null, companyId: null, noteIds: [] };
  }
}

const DEAL_STAGE_ENV: Record<AttioDealIntent, string> = {
  inbound: "ATTIO_DEAL_STAGE_INBOUND",
  quoted: "ATTIO_DEAL_STAGE_QUOTED",
  signed: "ATTIO_DEAL_STAGE_SIGNED",
  won: "ATTIO_DEAL_STAGE_WON",
};

const DEAL_STAGE_PATTERNS: Record<AttioDealIntent, RegExp[]> = {
  inbound: [/^lead$/i, /inbound/i, /^new$/i, /quote.?request/i, /prospect/i],
  quoted: [/quot/i, /proposal/i, /in progress/i, /negotiat/i],
  signed: [/sign/i, /contract/i, /in progress/i, /negotiat/i, /proposal/i],
  won: [/^won/i, /closed.?won/i, /\bwon\b/i, /paid/i, /complete/i],
};

export function dealIntentFromOpsStatus(status?: string | null): AttioDealIntent {
  switch (status) {
    case "customer_quoted":
      return "quoted";
    case "sales_order_signed":
    case "po_issued":
      return "signed";
    case "paid":
    case "in_transit":
    case "shipped":
    case "delivered":
    case "vendor_paid":
      return "won";
    default:
      return "inbound";
  }
}

export function dealNoteEventFromOpsStatus(status?: string | null): AttioDealNoteEvent | null {
  switch (status) {
    case "sales_order_signed":
      return "sales_order_signed";
    case "paid":
      return "paid";
    case "in_transit":
    case "shipped":
      return "shipped";
    case "delivered":
      return "delivered";
    default:
      return null;
  }
}

export function buildDealName(
  orderNumber?: string | null,
  companyName?: string | null,
  orderId?: string | null
): string {
  const number =
    orderNumber?.trim() ||
    (orderId ? `Quote ${orderId.replace(/-/g, "").slice(0, 8).toUpperCase()}` : "Quote");
  const company = companyName?.trim() || "Customer";
  return `${number} — ${company}`;
}

export function dealValueDollars(input: {
  productSubtotal?: number | null;
  deliveredTotalCents?: number | null;
}): number | null {
  if (input.deliveredTotalCents != null && Number.isFinite(input.deliveredTotalCents)) {
    return Math.round(input.deliveredTotalCents) / 100;
  }
  if (input.productSubtotal != null && Number.isFinite(input.productSubtotal)) {
    return Math.round(input.productSubtotal * 100) / 100;
  }
  return null;
}

function isLostStage(title: string): boolean {
  return /\blost\b/i.test(title);
}

function envStageOverride(intent: AttioDealIntent): string | null {
  const value = process.env[DEAL_STAGE_ENV[intent]]?.trim();
  return value || null;
}

export function matchDealStage(
  stages: AttioDealStage[],
  intent: AttioDealIntent,
  override?: string | null
): AttioDealStage | null {
  const active = stages.filter((stage) => stage.title.trim());
  if (!active.length) return null;

  const requested = override?.trim();
  if (requested) {
    const exact = active.find(
      (stage) => stage.id === requested || stage.title.toLowerCase() === requested.toLowerCase()
    );
    if (exact) return exact;
  }

  for (const pattern of DEAL_STAGE_PATTERNS[intent]) {
    const matched = active.find((stage) => pattern.test(stage.title) && (intent === "won" || !isLostStage(stage.title)));
    if (matched) return matched;
  }

  if (intent === "won") {
    const celebrated = active.find((stage) => stage.celebrationEnabled && !isLostStage(stage.title));
    if (celebrated) return celebrated;
    const lastOpen = [...active].reverse().find((stage) => !isLostStage(stage.title));
    return lastOpen || active[active.length - 1] || null;
  }

  if (intent === "inbound") return active[0] || null;
  return active[Math.min(1, active.length - 1)] || active[0] || null;
}

export function buildDealNoteTitle(event: AttioDealNoteEvent, orderLabel: string): string {
  switch (event) {
    case "sales_order_signed":
      return `Sales Order signed — ${orderLabel}`;
    case "paid":
      return `Payment received — ${orderLabel}`;
    case "shipped":
      return `Shipment update — ${orderLabel}`;
    case "delivered":
      return `Delivered — ${orderLabel}`;
  }
}

export function buildDealNoteContent(input: AttioDealOrderInput, event: AttioDealNoteEvent): string {
  const orderLabel = input.salesOrderNumber?.trim() || input.orderId;
  const delivered =
    input.deliveredTotalCents != null && Number.isFinite(input.deliveredTotalCents)
      ? `$${(Math.round(input.deliveredTotalCents) / 100).toFixed(2)}`
      : null;
  return [
    `# ${buildDealNoteTitle(event, orderLabel)}`,
    "",
    `- **Order:** ${orderLabel}`,
    input.companyName ? `- **Company:** ${input.companyName}` : null,
    input.customerName ? `- **Customer:** ${input.customerName}` : null,
    event === "sales_order_signed" && input.signerName
      ? `- **Signer:** ${input.signerName}${input.signerTitle ? `, ${input.signerTitle}` : ""}`
      : null,
    delivered ? `- **Delivered total:** ${delivered}` : null,
    event === "shipped" || event === "delivered"
      ? `- **Carrier:** ${input.carrierName?.trim() || "Not provided"}`
      : null,
    event === "shipped" || event === "delivered"
      ? `- **PRO / BOL:** ${input.proBolNumber?.trim() || "Not provided"}`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}

type AttioStatusListResponse = {
  data?: Array<{
    id?: { status_id?: string };
    title?: string;
    is_archived?: boolean;
    celebration_enabled?: boolean;
  }>;
};

type AttioWorkspaceMembersResponse = {
  data?: Array<{
    id?: { workspace_member_id?: string };
    email_address?: string;
    access_level?: string;
  }>;
};

async function listDealStages(): Promise<AttioDealStage[]> {
  if (cachedDealStages) return cachedDealStages;
  const payload = await attioFetch<AttioStatusListResponse>("/objects/deals/attributes/stage/statuses", {
    method: "GET",
  });
  if (!payload) return [];
  const stages = (payload.data ?? [])
    .filter((row) => row.title && !row.is_archived)
    .map((row) => ({
      id: row.id?.status_id || row.title || "",
      title: String(row.title),
      celebrationEnabled: Boolean(row.celebration_enabled),
    }))
    .filter((row) => row.id && row.title);
  cachedDealStages = stages;
  return stages;
}

async function resolveDealOwner(): Promise<string | null> {
  if (cachedDealOwner !== undefined) return cachedDealOwner;
  const override = process.env.ATTIO_DEAL_OWNER?.trim();
  if (override) {
    cachedDealOwner = override;
    return override;
  }

  const payload = await attioFetch<AttioWorkspaceMembersResponse>("/workspace_members", { method: "GET" });
  if (!payload) return null;
  const members = payload.data ?? [];
  const admin = members.find((member) => member.access_level === "admin" && member.email_address);
  const first = members.find((member) => member.email_address);
  cachedDealOwner = admin?.email_address || first?.email_address || admin?.id?.workspace_member_id || first?.id?.workspace_member_id || null;
  return cachedDealOwner;
}

async function queryDealByName(name: string): Promise<string | null> {
  const payload = await attioFetch<AttioQueryResponse>("/objects/deals/records/query", {
    method: "POST",
    body: { filter: { name }, limit: 1 },
  });
  return payload?.data?.[0]?.id?.record_id || null;
}

function buildDealValues(input: {
  name: string;
  stage?: string | null;
  owner?: string | null;
  value?: number | null;
  companyId?: string | null;
  personId?: string | null;
}): Record<string, unknown> {
  const values: Record<string, unknown> = { name: input.name };
  if (input.stage) values.stage = input.stage;
  if (input.owner) values.owner = input.owner;
  if (input.value != null && Number.isFinite(input.value)) values.value = input.value;
  if (input.companyId) {
    values.associated_company = { target_object: "companies", target_record_id: input.companyId };
  }
  if (input.personId) {
    values.associated_people = [{ target_object: "people", target_record_id: input.personId }];
  }
  return values;
}

async function createDealRecord(values: Record<string, unknown>): Promise<string | null> {
  const payload = await attioFetch<AttioRecordResponse>("/objects/deals/records", {
    method: "POST",
    body: { data: { values } },
  });
  return recordIdFrom(payload);
}

async function updateDealRecord(dealId: string, values: Record<string, unknown>): Promise<string | null> {
  const payload = await attioFetch<AttioRecordResponse>(`/objects/deals/records/${dealId}`, {
    method: "PATCH",
    body: { data: { values } },
  });
  return recordIdFrom(payload) || dealId;
}

export async function syncWireOrderDealToAttio(input: AttioDealOrderInput): Promise<AttioDealSyncResult> {
  const empty: AttioDealSyncResult = {
    skipped: true,
    personId: null,
    companyId: null,
    noteIds: [],
    dealId: null,
    stage: null,
  };
  if (!getAttioApiKey()) {
    warnMissingKeyOnce();
    return empty;
  }

  try {
    const { personId, companyId } = await syncPersonAndCompany({
      email: input.email,
      name: input.customerName,
      phone: input.phone,
      companyName: input.companyName,
    });

    const intent = dealIntentFromOpsStatus(input.opsStatus);
    const stages = await listDealStages();
    const matched = matchDealStage(stages, intent, envStageOverride(intent));
    const fallbackStage = matched?.title || envStageOverride(intent) || stages[0]?.title || "Lead";
    const owner = await resolveDealOwner();
    const name = buildDealName(input.salesOrderNumber, input.companyName || input.customerName, input.orderId);
    const value = dealValueDollars({
      productSubtotal: input.productSubtotal,
      deliveredTotalCents: input.deliveredTotalCents,
    });
    const values = buildDealValues({
      name,
      stage: fallbackStage,
      owner,
      value,
      companyId,
      personId,
    });

    let dealId = input.attioDealId?.trim() || null;
    if (!dealId) dealId = await queryDealByName(name);

    if (dealId) {
      const updated = await updateDealRecord(dealId, values);
      dealId = updated || dealId;
    } else {
      dealId = await createDealRecord(values);
      if (!dealId && fallbackStage !== "Lead") {
        dealId = await createDealRecord({ ...values, stage: "Lead" });
      }
      if (!dealId && stages[0]?.title && stages[0].title !== fallbackStage) {
        dealId = await createDealRecord({ ...values, stage: stages[0].title });
      }
    }

    const noteIds: string[] = [];
    const noteEvent = input.noteEvent ?? null;
    if (dealId && noteEvent) {
      const noteId = await createNote({
        parentObject: "deals",
        parentRecordId: dealId,
        title: buildDealNoteTitle(noteEvent, input.salesOrderNumber?.trim() || input.orderId),
        content: buildDealNoteContent(input, noteEvent),
      });
      if (noteId) noteIds.push(noteId);
    }

    return {
      skipped: false,
      personId,
      companyId,
      noteIds,
      dealId,
      stage: fallbackStage,
    };
  } catch (error) {
    console.error("Attio deal sync failed", error);
    return { skipped: false, personId: null, companyId: null, noteIds: [], dealId: null, stage: null };
  }
}

