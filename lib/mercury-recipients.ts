/**
 * Mercury recipient matching for vendor W-9 and remittance checks.
 * Bank routing and account numbers are inspected here and never returned.
 */

export const MERCURY_TAX_FORM_TYPES = ["w9", "w8ben", "w8bene"] as const;

export type MercuryRecipient = {
  id: string;
  name: string;
  nickname: string | null;
  emails: string[];
  contactEmail: string | null;
  status: string;
  defaultPaymentMethod: string | null;
  electronicRoutingInfo: Record<string, unknown> | null;
  checkInfo: Record<string, unknown> | null;
  domesticWireRoutingInfo: Record<string, unknown> | null;
  realTimePaymentRoutingInfo: Record<string, unknown> | null;
  internationalWireRoutingInfo: Record<string, unknown> | null;
  attachments: unknown[];
  attachmentsProvided: boolean;
};

export type MercuryAttachment = {
  id: string;
  recipientId: string;
  formType: string;
};

export type MercuryVendorMatchInput = {
  name: string;
  dba_name?: string | null;
  email?: string | null;
  remit_email?: string | null;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function cleanText(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

export function normalizeMercuryEmail(value: unknown): string {
  return cleanText(value).toLowerCase();
}

export function normalizeMercuryName(value: unknown): string {
  return cleanText(value)
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(llc|inc|incorporated|co|company|corp|corporation|ltd|limited)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function objectOrNull(value: unknown): Record<string, unknown> | null {
  return asRecord(value);
}

export function normalizeMercuryRecipient(value: unknown): MercuryRecipient | null {
  const row = asRecord(value);
  if (!row) return null;
  const id = cleanText(row.id);
  if (!id) return null;
  const emails = Array.isArray(row.emails)
    ? row.emails.map((email) => normalizeMercuryEmail(email)).filter(isEmail)
    : [];
  const contactEmail = normalizeMercuryEmail(row.contactEmail ?? row.contact_email);
  return {
    id,
    name: cleanText(row.name),
    nickname: cleanText(row.nickname) || null,
    emails,
    contactEmail: isEmail(contactEmail) ? contactEmail : null,
    status: cleanText(row.status).toLowerCase(),
    defaultPaymentMethod: cleanText(row.defaultPaymentMethod ?? row.default_payment_method) || null,
    electronicRoutingInfo: objectOrNull(row.electronicRoutingInfo ?? row.electronic_routing_info),
    checkInfo: objectOrNull(row.checkInfo ?? row.check_info),
    domesticWireRoutingInfo: objectOrNull(row.domesticWireRoutingInfo ?? row.domestic_wire_routing_info),
    realTimePaymentRoutingInfo: objectOrNull(row.realTimePaymentRoutingInfo ?? row.real_time_payment_routing_info),
    internationalWireRoutingInfo: objectOrNull(row.internationalWireRoutingInfo ?? row.international_wire_routing_info),
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    attachmentsProvided: Array.isArray(row.attachments),
  };
}

export function attachmentFormType(value: unknown): string {
  const row = asRecord(value);
  if (!row) return "";
  return cleanText(row.formType ?? row.taxFormType ?? row.form_type ?? row.tax_form_type).toLowerCase();
}

export function normalizeMercuryAttachment(value: unknown): MercuryAttachment | null {
  const row = asRecord(value);
  if (!row) return null;
  const recipientId = cleanText(row.recipientId ?? row.recipient_id);
  if (!recipientId) return null;
  return { id: cleanText(row.id), recipientId, formType: attachmentFormType(row) };
}

export function isMercuryTaxFormType(value: string): boolean {
  return (MERCURY_TAX_FORM_TYPES as readonly string[]).includes(value.trim().toLowerCase());
}

export function recipientHasTaxForm(recipient: MercuryRecipient, attachments: MercuryAttachment[] = []): boolean {
  if (recipient.status !== "active") return false;
  const inline = recipient.attachments.some((attachment) => isMercuryTaxFormType(attachmentFormType(attachment)));
  if (inline) return true;
  return attachments.some(
    (attachment) => attachment.recipientId === recipient.id && isMercuryTaxFormType(attachment.formType)
  );
}

function hasAchDetails(info: Record<string, unknown> | null): boolean {
  if (!info) return false;
  const routing = cleanText(info.routingNumber ?? info.routing_number);
  const account = cleanText(info.accountNumber ?? info.account_number);
  return Boolean(routing && account);
}

function hasPaymentObject(info: Record<string, unknown> | null): boolean {
  if (!info) return false;
  return Object.values(info).some((value) => {
    if (value == null) return false;
    if (typeof value === "string") return value.trim().length > 0;
    if (typeof value === "object") return Object.keys(value as object).length > 0;
    return true;
  });
}

export function recipientRemittanceReady(recipient: MercuryRecipient): boolean {
  if (recipient.status !== "active") return false;
  if (hasAchDetails(recipient.electronicRoutingInfo)) return true;
  if (hasPaymentObject(recipient.checkInfo)) return true;
  if (hasPaymentObject(recipient.domesticWireRoutingInfo)) return true;
  if (hasPaymentObject(recipient.realTimePaymentRoutingInfo)) return true;
  if (hasPaymentObject(recipient.internationalWireRoutingInfo)) return true;
  return Boolean(recipient.defaultPaymentMethod);
}

export function recipientEmails(recipient: MercuryRecipient): string[] {
  return Array.from(new Set([...recipient.emails, recipient.contactEmail].filter((email): email is string => Boolean(email))));
}

function recipientNames(recipient: MercuryRecipient): string[] {
  return [normalizeMercuryName(recipient.name), normalizeMercuryName(recipient.nickname)].filter((name) => name.length >= 3);
}

function verificationScore(recipient: MercuryRecipient, attachments: MercuryAttachment[]): number {
  return (recipientHasTaxForm(recipient, attachments) ? 2 : 0) + (recipientRemittanceReady(recipient) ? 1 : 0);
}

function bestRecipient(recipients: MercuryRecipient[], attachments: MercuryAttachment[]): MercuryRecipient | null {
  if (!recipients.length) return null;
  return [...recipients].sort((left, right) => verificationScore(right, attachments) - verificationScore(left, attachments))[0] ?? null;
}

function recipientsWithEmail(recipients: MercuryRecipient[], email: string): MercuryRecipient[] {
  return recipients.filter((recipient) => recipientEmails(recipient).includes(email));
}

export function matchVendorToMercuryRecipient(
  vendor: MercuryVendorMatchInput,
  recipients: MercuryRecipient[],
  attachments: MercuryAttachment[] = []
): MercuryRecipient | null {
  const active = recipients.filter((recipient) => recipient.status === "active");
  const remitEmail = normalizeMercuryEmail(vendor.remit_email);
  const contactEmail = normalizeMercuryEmail(vendor.email);

  if (isEmail(remitEmail)) {
    const hits = recipientsWithEmail(active, remitEmail);
    if (hits.length) return bestRecipient(hits, attachments);
  }
  if (isEmail(contactEmail) && contactEmail !== remitEmail) {
    const hits = recipientsWithEmail(active, contactEmail);
    if (hits.length) return bestRecipient(hits, attachments);
  }

  const vendorNames = [normalizeMercuryName(vendor.name), normalizeMercuryName(vendor.dba_name)].filter(
    (name) => name.length >= 3
  );
  if (!vendorNames.length) return null;
  const hits = active.filter((recipient) => recipientNames(recipient).some((name) => vendorNames.includes(name)));
  if (hits.length === 1) return hits[0] ?? null;
  return null;
}

export function parseMercuryRecipientsPayload(body: unknown): { recipients: MercuryRecipient[]; nextPage: string | null } {
  if (Array.isArray(body)) {
    return {
      recipients: body.map(normalizeMercuryRecipient).filter((row): row is MercuryRecipient => Boolean(row)),
      nextPage: null,
    };
  }
  const record = asRecord(body);
  if (!record) return { recipients: [], nextPage: null };
  const list = record.recipients ?? record.data ?? record.results;
  const recipients = Array.isArray(list)
    ? list.map(normalizeMercuryRecipient).filter((row): row is MercuryRecipient => Boolean(row))
    : [];
  const page = asRecord(record.page);
  const next = page?.nextPage ?? page?.next_page ?? record.nextPage ?? record.next_page ?? null;
  return { recipients, nextPage: typeof next === "string" && next.trim() ? next.trim() : null };
}

export function parseMercuryAttachmentsPayload(body: unknown): { attachments: MercuryAttachment[]; nextPage: string | null } {
  if (Array.isArray(body)) {
    return {
      attachments: body.map(normalizeMercuryAttachment).filter((row): row is MercuryAttachment => Boolean(row)),
      nextPage: null,
    };
  }
  const record = asRecord(body);
  if (!record) return { attachments: [], nextPage: null };
  const list = record.attachments ?? record.data ?? record.results;
  const attachments = Array.isArray(list)
    ? list.map(normalizeMercuryAttachment).filter((row): row is MercuryAttachment => Boolean(row))
    : [];
  const page = asRecord(record.page);
  const next = page?.nextPage ?? page?.next_page ?? record.nextPage ?? record.next_page ?? null;
  return { attachments, nextPage: typeof next === "string" && next.trim() ? next.trim() : null };
}
