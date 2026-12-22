/**
 * Fault-tolerant Attio v2 REST client for Bandit Wire order and lead sync.
 *
 * Uses only standard Free-plan objects: companies, people, and notes.
 * Missing ATTIO_API_KEY or any Attio API failure is logged and skipped so
 * checkout and quote submission never fail because of CRM sync.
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

export function getAttioApiKey(): string | null {
  const key = process.env.ATTIO_API_KEY?.trim();
  return key ? key : null;
}

export function resetAttioMissingKeyWarning(): void {
  missingKeyWarned = false;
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
  parentObject: "people" | "companies";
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

