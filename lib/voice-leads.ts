/**
 * Voice-agent lead follow-up: parse structured wire-quote topics, skip
 * obvious synthetic QA calls, sync to Attio, and send the same internal
 * alert email used by web lead submissions.
 *
 * Follow-up is always best-effort. Callers should schedule it after the
 * HTTP response so ElevenLabs tool latency stays independent of CRM/email.
 */

import { after } from "next/server";
import { syncLeadToAttio } from "@/lib/attio";
import { orderNotifyEmail, sendEmail, wrapEmailHtml } from "@/lib/email";
import { buildQuoteNotificationEmail } from "@/lib/order-emails";
import { parseTaxExemption, type TaxExemptionDetails } from "@/lib/tax-exemption";
import { normalizePhone } from "@/lib/voice-tools";

export const WIRE_QUOTE_TOPIC_PREFIX = "WIRE QUOTE";

export const VOICE_DATA_COLLECTION_FIELDS = [
  "inquiry_type",
  "caller_name",
  "company",
  "callback_phone",
  "email",
  "wire_spec_or_baler_model",
  "quantity_and_unit",
  "delivery_city_state_zip",
  "liftgate_or_dock",
  "tax_exempt",
] as const;

export const VOICE_EVALUATION_CRITERIA = [
  "wire_forward_and_professional",
  "no_confidential_info_leaked",
  "captured_required_quote_fields",
] as const;

export type VoiceDataCollectionField = (typeof VOICE_DATA_COLLECTION_FIELDS)[number];

export type WireQuoteTopic = {
  isWireQuote: boolean;
  rawTopic: string;
  wireSpec: string | null;
  quantity: string | null;
  delivery: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  access: string | null;
  taxExempt: boolean | null;
  email: string | null;
  callbackPhone: string | null;
  notes: string | null;
};

export type VoiceCollectedLead = {
  inquiryType: string | null;
  callerName: string | null;
  company: string | null;
  callbackPhone: string | null;
  email: string | null;
  wireSpec: string | null;
  quantity: string | null;
  delivery: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
  access: string | null;
  taxExempt: boolean | null;
};

export type VoiceEvaluationResult = {
  result: string | null;
  rationale: string | null;
};

export type VoicePostcallAnalysis = {
  dataCollection: Record<string, string | null>;
  evaluation: Record<string, VoiceEvaluationResult>;
  collectedLead: VoiceCollectedLead;
};

export type VoiceLeadFollowupInput = {
  formType: string;
  leadId?: string | null;
  conversationId?: string | null;
  name?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  topic?: string | null;
  notes?: string | null;
  urgency?: string | null;
  preferredWindow?: string | null;
  targetAgent?: string | null;
  equipmentType?: string | null;
  serviceType?: string | null;
  siteAddress?: string | null;
  quantity?: string | null;
  productType?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
  access?: string | null;
  taxExempt?: boolean | null;
  source?: string | null;
};

export type VoiceEscalationAlertInput = {
  conversationId?: string | null;
  phone?: string | null;
  reason: string;
  urgency: string;
  notes?: string | null;
};

export type VoiceLeadFollowupResult = {
  skipped: boolean;
  emailed: boolean;
  synced: boolean;
};

export type VoiceLeadDeps = {
  sendEmail: typeof sendEmail;
  syncLeadToAttio: typeof syncLeadToAttio;
  orderNotifyEmail: typeof orderNotifyEmail;
};

export type VoiceLeadLookupClient = {
  from: (table: string) => {
    select: (columns: string) => VoiceLeadQuery;
  };
};

type VoiceLeadQuery = {
  eq: (column: string, value: string | number) => VoiceLeadQuery;
  ilike: (column: string, value: string) => VoiceLeadQuery;
  in: (column: string, values: string[]) => VoiceLeadQuery;
  order: (column: string, options: { ascending: boolean }) => VoiceLeadQuery;
  limit: (count: number) => VoiceLeadQuery;
  maybeSingle: () => Promise<{ data: Record<string, unknown> | null }>;
} & PromiseLike<{ data: Array<Record<string, unknown>> | null }>;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const SYNTHETIC_EMAIL_RE = /@(example\.com|example\.org|example\.net|test\.invalid)$/i;
const EMPTY_INQUIRY_RE = /^(unknown|none|n\/a|na|null|hang[\s-]?up|no inquiry|no data|not provided)$/i;

const defaultDeps: VoiceLeadDeps = {
  sendEmail,
  syncLeadToAttio,
  orderNotifyEmail,
};

function asTrimmed(value: unknown): string | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed : null;
}

function parseYesNo(value: string | null): boolean | null {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  if (["yes", "y", "true", "1", "tax-exempt", "tax exempt", "exempt"].includes(normalized)) return true;
  if (["no", "n", "false", "0", "taxable", "not exempt"].includes(normalized)) return false;
  return null;
}

export function parseDeliveryLocation(raw?: string | null): {
  delivery: string | null;
  city: string | null;
  state: string | null;
  zip: string | null;
} {
  const delivery = asTrimmed(raw);
  if (!delivery) return { delivery: null, city: null, state: null, zip: null };

  const comma = delivery.match(/^(.+?),\s*([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)$/);
  if (comma) {
    return { delivery, city: comma[1].trim(), state: comma[2].toUpperCase(), zip: comma[3] };
  }

  const spaced = delivery.match(/^(.+?)\s+([A-Za-z]{2})\s+(\d{5}(?:-\d{4})?)$/);
  if (spaced) {
    return { delivery, city: spaced[1].trim(), state: spaced[2].toUpperCase(), zip: spaced[3] };
  }

  const cityState = delivery.match(/^(.+?),\s*([A-Za-z]{2})$/);
  if (cityState) {
    return { delivery, city: cityState[1].trim(), state: cityState[2].toUpperCase(), zip: null };
  }

  return { delivery, city: null, state: null, zip: null };
}

function topicFieldMap(topic: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const segment of topic.split("|")) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const match = trimmed.match(/^([^:]+):\s*(.*)$/);
    if (!match) continue;
    const key = match[1].trim().toLowerCase().replace(/[_/]+/g, " ").replace(/\s+/g, " ");
    const value = match[2].trim();
    if (value) fields[key] = value;
  }
  return fields;
}

function firstField(fields: Record<string, string>, keys: string[]): string | null {
  for (const key of keys) {
    const value = asTrimmed(fields[key]);
    if (value) return value;
  }
  return null;
}

export function parseWireQuoteTopic(topic?: string | null): WireQuoteTopic {
  const rawTopic = asTrimmed(topic) || "";
  const isWireQuote = new RegExp(`^\\s*${WIRE_QUOTE_TOPIC_PREFIX}\\b`, "i").test(rawTopic);
  const fields = topicFieldMap(rawTopic);
  const deliveryRaw = firstField(fields, ["deliver to", "delivery", "ship to", "location"]);
  const location = parseDeliveryLocation(deliveryRaw);
  const email =
    firstField(fields, ["email", "e-mail"]) ||
    (rawTopic.match(EMAIL_RE)?.[0] ?? null);
  const callbackPhone = normalizePhone(firstField(fields, ["callback", "callback phone", "phone"]));

  return {
    isWireQuote,
    rawTopic,
    wireSpec: firstField(fields, ["wire baler", "wire", "baler", "spec", "model", "wire spec"]),
    quantity: firstField(fields, ["qty", "quantity", "qty unit"]),
    delivery: location.delivery,
    city: location.city,
    state: location.state,
    zip: location.zip,
    access: firstField(fields, ["access", "dock", "liftgate", "liftgate or dock"]),
    taxExempt: parseYesNo(firstField(fields, ["tax-exempt", "tax exempt", "taxexempt"])),
    email: email ? email.toLowerCase() : null,
    callbackPhone,
    notes: firstField(fields, ["notes", "note"]),
  };
}

function collectedRawValue(entry: unknown): string | null {
  if (entry == null) return null;
  if (typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean") {
    return asTrimmed(entry);
  }
  if (typeof entry === "object") {
    const record = entry as Record<string, unknown>;
    if ("value" in record) return collectedRawValue(record.value);
    if ("data" in record) return collectedRawValue(record.data);
  }
  return null;
}

function resultsMap(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== "object") return {};
  if (Array.isArray(raw)) {
    const mapped: Record<string, unknown> = {};
    for (const item of raw) {
      if (!item || typeof item !== "object") continue;
      const record = item as Record<string, unknown>;
      const key = asTrimmed(record.data_collection_id) || asTrimmed(record.criteria_id) || asTrimmed(record.id);
      if (key) mapped[key] = record;
    }
    return mapped;
  }
  return raw as Record<string, unknown>;
}

export function parsePostcallAnalysis(analysis: unknown): VoicePostcallAnalysis {
  const source = analysis && typeof analysis === "object" ? (analysis as Record<string, unknown>) : {};
  const collection = {
    ...resultsMap(source.data_collection_results_list),
    ...resultsMap(source.data_collection_results),
    ...resultsMap(source.data_collection),
  };
  const evaluationSource = {
    ...resultsMap(source.evaluation_criteria_results_list),
    ...resultsMap(source.evaluation_criteria_results),
    ...resultsMap(source.evaluation),
  };

  const dataCollection: Record<string, string | null> = {};
  for (const field of VOICE_DATA_COLLECTION_FIELDS) {
    dataCollection[field] = collectedRawValue(collection[field]);
  }
  for (const [key, value] of Object.entries(collection)) {
    if (!(key in dataCollection)) dataCollection[key] = collectedRawValue(value);
  }

  const evaluation: Record<string, VoiceEvaluationResult> = {};
  for (const [key, value] of Object.entries(evaluationSource)) {
    if (value && typeof value === "object") {
      const record = value as Record<string, unknown>;
      evaluation[key] = {
        result: asTrimmed(record.result) || asTrimmed(record.status),
        rationale: asTrimmed(record.rationale) || asTrimmed(record.reason),
      };
    } else {
      evaluation[key] = { result: asTrimmed(value), rationale: null };
    }
  }

  const delivery = parseDeliveryLocation(dataCollection.delivery_city_state_zip);
  const collectedLead: VoiceCollectedLead = {
    inquiryType: dataCollection.inquiry_type,
    callerName: dataCollection.caller_name,
    company: dataCollection.company,
    callbackPhone: normalizePhone(dataCollection.callback_phone),
    email: dataCollection.email ? dataCollection.email.toLowerCase() : null,
    wireSpec: dataCollection.wire_spec_or_baler_model,
    quantity: dataCollection.quantity_and_unit,
    delivery: delivery.delivery,
    city: delivery.city,
    state: delivery.state,
    zip: delivery.zip,
    access: dataCollection.liftgate_or_dock,
    taxExempt: parseYesNo(dataCollection.tax_exempt),
  };

  return { dataCollection, evaluation, collectedLead };
}

export function hasExtractedLeadData(collected: VoiceCollectedLead): boolean {
  const quoteBits = [
    collected.email,
    collected.company,
    collected.callerName,
    collected.wireSpec,
    collected.quantity,
    collected.delivery,
    collected.access,
  ].some(Boolean);
  const inquiry = collected.inquiryType?.trim() || "";
  const inquiryLooksLikeLead = Boolean(inquiry) && !EMPTY_INQUIRY_RE.test(inquiry);
  return quoteBits || inquiryLooksLikeLead;
}

export function isSyntheticVoiceCall(input: {
  conversationId?: string | null;
  name?: string | null;
  email?: string | null;
  company?: string | null;
  topic?: string | null;
  notes?: string | null;
  metadata?: Record<string, unknown> | null;
}): boolean {
  const metadata = input.metadata ?? {};
  if (metadata.is_test === true || metadata.test === true || metadata.qa === true) return true;

  const conversationId = input.conversationId?.trim() || "";
  if (/^(test|qa)[_-]/i.test(conversationId)) return true;

  const email = input.email?.trim() || "";
  if (email && SYNTHETIC_EMAIL_RE.test(email)) return true;

  const blob = [input.name, input.company, input.topic, input.notes]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return /\b(qa test|synthetic qa|test call|elevenlabs test)\b/.test(blob);
}

export function taxExemptionFromVoice(taxExempt?: boolean | null, companyName?: string | null): TaxExemptionDetails {
  return parseTaxExemption({
    taxExempt: taxExempt === true,
    companyName: companyName || undefined,
  });
}

export function mergeVoiceLeadFields(input: VoiceLeadFollowupInput): VoiceLeadFollowupInput {
  const parsed = parseWireQuoteTopic(input.topic);
  return {
    ...input,
    email: input.email || parsed.email,
    phone: input.phone || parsed.callbackPhone,
    quantity: input.quantity || parsed.quantity,
    productType: input.productType || parsed.wireSpec,
    equipmentType: input.equipmentType || parsed.wireSpec,
    city: input.city || parsed.city,
    state: input.state || parsed.state,
    zip: input.zip || parsed.zip,
    access: input.access || parsed.access,
    taxExempt: input.taxExempt ?? parsed.taxExempt,
    notes: [input.notes, parsed.notes].filter(Boolean).join(" · ") || input.notes || parsed.notes,
  };
}

function leadNoteLines(input: VoiceLeadFollowupInput): string[] {
  return [
    input.conversationId ? `Conversation: ${input.conversationId}` : null,
    input.topic ? `Topic: ${input.topic}` : null,
    input.preferredWindow ? `Preferred time: ${input.preferredWindow}` : null,
    input.targetAgent ? `Route to: ${input.targetAgent}` : null,
    input.serviceType ? `Service type: ${input.serviceType}` : null,
    input.siteAddress ? `Site: ${input.siteAddress}` : null,
    input.access ? `Access: ${input.access}` : null,
    input.zip ? `ZIP: ${input.zip}` : null,
    input.notes ? `Notes: ${input.notes}` : null,
    input.source ? `Source: ${input.source}` : null,
  ].filter((line): line is string => Boolean(line));
}

export async function followUpVoiceLead(
  rawInput: VoiceLeadFollowupInput,
  deps: VoiceLeadDeps = defaultDeps
): Promise<VoiceLeadFollowupResult> {
  const input = mergeVoiceLeadFields(rawInput);
  if (
    isSyntheticVoiceCall({
      conversationId: input.conversationId,
      name: input.name,
      email: input.email,
      company: input.company,
      topic: input.topic,
      notes: input.notes,
    })
  ) {
    return { skipped: true, emailed: false, synced: false };
  }

  const taxExemption = taxExemptionFromVoice(input.taxExempt, input.company);
  const location = [input.city, input.state, input.zip].filter(Boolean).join(", ");
  const notification = buildQuoteNotificationEmail({
    title: "New Bandit Wire voice lead",
    taxExemption,
    lines: [
      `Form: ${input.formType}`,
      `Customer: ${input.name || ""} <${input.email || ""}>`,
      input.company ? `Company: ${input.company}` : null,
      input.phone ? `Phone: ${input.phone}` : null,
      input.equipmentType || input.productType
        ? `Wire / baler: ${input.productType || input.equipmentType}`
        : null,
      input.quantity ? `Quantity: ${input.quantity}` : null,
      location ? `Location: ${location}` : null,
      input.access ? `Access: ${input.access}` : null,
      input.urgency ? `Urgency: ${input.urgency}` : null,
      ...leadNoteLines(input),
    ],
  });

  let emailed = false;
  try {
    const result = await deps.sendEmail({
      to: deps.orderNotifyEmail(),
      subject: `Bandit Wire voice lead: ${input.company || input.name || input.formType}`,
      text: notification.text,
      html: wrapEmailHtml("Voice lead notification", `<p>A new Bandit Wire voice lead is ready for follow-up.</p>`, {
        cards: [
          {
            title: "Voice lead",
            rows: [
              { label: "Form", value: input.formType },
              { label: "Customer", value: `${input.name || ""} <${input.email || ""}>` },
              { label: "Company", value: input.company },
              { label: "Phone", value: input.phone },
              { label: "Wire / baler", value: input.productType || input.equipmentType },
              { label: "Quantity", value: input.quantity },
              { label: "Location", value: location },
              { label: "Access", value: input.access },
              { label: "Urgency", value: input.urgency },
              { label: "Conversation", value: input.conversationId },
              { label: "Notes", value: leadNoteLines(input).join(" · ") },
            ],
          },
        ],
      }),
      tags: ["lead-request", "voice-lead"],
    });
    emailed = result.ok;
  } catch (error) {
    console.error("voice lead notification email failed", error);
  }

  let synced = false;
  try {
    const result = await deps.syncLeadToAttio({
      email: input.email,
      name: input.name,
      phone: input.phone,
      companyName: input.company,
      note: {
        formType: input.formType,
        balerType: input.equipmentType,
        wireSpecs: input.productType,
        quantity: input.quantity,
        notes: leadNoteLines(input).join(" · ") || input.notes || null,
        taxExemption,
        customerName: input.name,
        customerEmail: input.email,
        companyName: input.company,
        phone: input.phone,
        city: input.city,
        state: input.state,
        zip: input.zip,
        access: input.access,
        conversationId: input.conversationId,
      },
    });
    synced = !result.skipped;
  } catch (error) {
    console.error("Attio voice lead sync failed", error);
  }

  return { skipped: false, emailed, synced };
}

export async function sendVoiceEscalationAlert(
  input: VoiceEscalationAlertInput,
  deps: VoiceLeadDeps = defaultDeps
): Promise<VoiceLeadFollowupResult> {
  if (
    isSyntheticVoiceCall({
      conversationId: input.conversationId,
      notes: input.notes,
      topic: input.reason,
    })
  ) {
    return { skipped: true, emailed: false, synced: false };
  }

  try {
    const notification = buildQuoteNotificationEmail({
      title: "Bandit Wire voice escalation",
      taxExemption: parseTaxExemption({}),
      lines: [
        `Urgency: ${input.urgency}`,
        `Reason: ${input.reason}`,
        input.phone ? `Phone: ${input.phone}` : null,
        input.notes ? `Notes: ${input.notes}` : null,
        input.conversationId ? `Conversation: ${input.conversationId}` : null,
      ],
    });
    const result = await deps.sendEmail({
      to: deps.orderNotifyEmail(),
      subject: `Bandit Wire voice escalation: ${input.urgency}`,
      text: notification.text,
      html: wrapEmailHtml("Voice escalation", `<p>Kevin flagged a call for human follow-up.</p>`, {
        cards: [
          {
            title: "Escalation",
            rows: [
              { label: "Urgency", value: input.urgency },
              { label: "Reason", value: input.reason },
              { label: "Phone", value: input.phone },
              { label: "Notes", value: input.notes },
              { label: "Conversation", value: input.conversationId },
            ],
          },
        ],
      }),
      tags: ["voice-escalation"],
    });
    return { skipped: false, emailed: result.ok, synced: false };
  } catch (error) {
    console.error("voice escalation email failed", error);
    return { skipped: false, emailed: false, synced: false };
  }
}

export function scheduleVoiceFollowup(work: () => Promise<unknown>): void {
  const run = () =>
    Promise.resolve()
      .then(work)
      .catch((error) => {
        console.error("voice lead follow-up failed", error);
      });
  try {
    after(run);
  } catch {
    void run();
  }
}

async function firstRow(
  query: VoiceLeadQuery
): Promise<Record<string, unknown> | null> {
  const single = await query.maybeSingle();
  return single.data;
}

export async function findExistingLeadIdForConversation(
  supabase: { from: (table: string) => any },
  conversationId: string
): Promise<string | null> {
  const conv = conversationId.trim();
  if (!conv) return null;

  const call = await firstRow(
    supabase.from("calls").select("lead_id").eq("conversation_id", conv).limit(1)
  );
  const callLeadId = asTrimmed(call?.lead_id);
  if (callLeadId) return callLeadId;

  const toolRows = await supabase
    .from("voice_tool_log")
    .select("tool_name, response, status_code")
    .eq("conversation_id", conv)
    .eq("status_code", 200)
    .in("tool_name", ["schedule_callback", "create_service_ticket"])
    .order("created_at", { ascending: false })
    .limit(5);

  for (const row of toolRows.data ?? []) {
    const response = (row.response as Record<string, unknown> | null) ?? null;
    const leadId = asTrimmed(response?.lead_id) || asTrimmed(response?.ticket_id);
    if (leadId) return leadId;
  }

  const lead = await firstRow(
    supabase
      .from("leads")
      .select("id")
      .ilike("issue_description", `%${conv}%`)
      .order("created_at", { ascending: false })
      .limit(1)
  );
  return asTrimmed(lead?.id);
}

export function fallbackFormType(collected: VoiceCollectedLead): "voice_callback" | "service_request" {
  const inquiry = collected.inquiryType?.toLowerCase() || "";
  if (/\b(service|repair|pickup|maintenance|broken|ticket)\b/.test(inquiry)) {
    return "service_request";
  }
  return "voice_callback";
}

export function buildFallbackIssueDescription(input: {
  conversationId: string;
  collected: VoiceCollectedLead;
  summary?: string | null;
}): string {
  const collected = input.collected;
  return [
    collected.inquiryType ? `Inquiry: ${collected.inquiryType}` : "Inquiry: voice post-call",
    collected.wireSpec ? `Wire/baler: ${collected.wireSpec}` : null,
    collected.quantity ? `Qty: ${collected.quantity}` : null,
    collected.delivery ? `Deliver to: ${collected.delivery}` : null,
    collected.access ? `Access: ${collected.access}` : null,
    collected.taxExempt == null ? null : `Tax-exempt: ${collected.taxExempt ? "yes" : "no"}`,
    collected.email ? `Email: ${collected.email}` : null,
    collected.callbackPhone ? `Callback: ${collected.callbackPhone}` : null,
    input.summary ? `Summary: ${input.summary}` : null,
    `Conversation: ${input.conversationId}`,
  ]
    .filter(Boolean)
    .join(" | ");
}
