import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  fallbackFormType,
  findExistingLeadIdForConversation,
  followUpVoiceLead,
  hasExtractedLeadData,
  isSyntheticVoiceCall,
  parsePostcallAnalysis,
  parseWireQuoteTopic,
  sendVoiceEscalationAlert,
  type VoiceLeadDeps,
  type VoiceLeadLookupClient,
} from "../lib/voice-leads";

const WIRE_QUOTE_TOPIC =
  "WIRE QUOTE | Wire/baler: 12.5 ga galvanized | Qty: 4 pallets | Deliver to: Jackson, MS 39201 | Access: liftgate | Tax-exempt: yes | Email: Pat@AcmeRecycling.com | Callback: 601-555-0199 | Notes: call after 3";

function mockDeps(overrides: Partial<VoiceLeadDeps> = {}): VoiceLeadDeps & {
  emails: Array<{ to: string | string[]; subject: string }>;
  attio: unknown[];
} {
  const emails: Array<{ to: string | string[]; subject: string }> = [];
  const attio: unknown[] = [];
  return {
    emails,
    attio,
    orderNotifyEmail: () => "alerts@banditwire.com",
    sendEmail: async (payload) => {
      emails.push({ to: payload.to, subject: payload.subject });
      return { ok: true, transport: "log" };
    },
    syncLeadToAttio: async (input) => {
      attio.push(input);
      return { skipped: false, personId: "person_1", companyId: "company_1", noteIds: ["note_1"] };
    },
    ...overrides,
  };
}

function fakeLookup(tables: Record<string, Array<Record<string, unknown>>>): VoiceLeadLookupClient {
  return {
    from(table: string) {
      const rows = tables[table] ?? [];
      const filters: Array<(row: Record<string, unknown>) => boolean> = [];
      const query = {
        select() {
          return query;
        },
        eq(column: string, value: string | number) {
          filters.push((row) => row[column] === value);
          return query;
        },
        ilike(column: string, pattern: string) {
          const needle = pattern.replace(/%/g, "").toLowerCase();
          filters.push((row) => String(row[column] ?? "").toLowerCase().includes(needle));
          return query;
        },
        in(column: string, values: string[]) {
          filters.push((row) => values.includes(String(row[column] ?? "")));
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return query;
        },
        async maybeSingle() {
          const matched = rows.filter((row) => filters.every((fn) => fn(row)));
          return { data: matched[0] ?? null };
        },
        then(resolve: (value: { data: Array<Record<string, unknown>> }) => unknown, reject?: (reason: unknown) => unknown) {
          const matched = rows.filter((row) => filters.every((fn) => fn(row)));
          return Promise.resolve({ data: matched }).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

describe("parseWireQuoteTopic", () => {
  it("extracts structured wire-quote fields from Kevin's topic string", () => {
    const parsed = parseWireQuoteTopic(WIRE_QUOTE_TOPIC);
    assert.equal(parsed.isWireQuote, true);
    assert.equal(parsed.wireSpec, "12.5 ga galvanized");
    assert.equal(parsed.quantity, "4 pallets");
    assert.equal(parsed.delivery, "Jackson, MS 39201");
    assert.equal(parsed.city, "Jackson");
    assert.equal(parsed.state, "MS");
    assert.equal(parsed.zip, "39201");
    assert.equal(parsed.access, "liftgate");
    assert.equal(parsed.taxExempt, true);
    assert.equal(parsed.email, "pat@acmerecycling.com");
    assert.equal(parsed.callbackPhone, "+16015550199");
    assert.equal(parsed.notes, "call after 3");
  });

  it("still extracts an email from an unstructured callback topic", () => {
    const parsed = parseWireQuoteTopic("Need a callback about pricing, email pat@gmail.com");
    assert.equal(parsed.isWireQuote, false);
    assert.equal(parsed.email, "pat@gmail.com");
    assert.equal(parsed.wireSpec, null);
  });
});

describe("post-call analysis parsing", () => {
  it("reads ElevenLabs data collection objects and evaluation results", () => {
    const parsed = parsePostcallAnalysis({
      data_collection_results: {
        inquiry_type: { value: "wire quote", rationale: "caller asked for pricing" },
        caller_name: { value: "Pat Buyer" },
        company: { value: "Acme Recycling" },
        callback_phone: { value: "6015550199" },
        email: { value: "pat@acmerecycling.com" },
        wire_spec_or_baler_model: { value: "Harris HLO" },
        quantity_and_unit: { value: "2 boxes" },
        delivery_city_state_zip: { value: "Jackson, MS 39201" },
        liftgate_or_dock: { value: "dock" },
        tax_exempt: { value: "no" },
      },
      evaluation_criteria_results: {
        wire_forward_and_professional: { result: "success", rationale: "stayed on script" },
        no_confidential_info_leaked: { result: "success", rationale: "no costs mentioned" },
        captured_required_quote_fields: { result: "failure", rationale: "missing email" },
      },
    });

    assert.equal(parsed.collectedLead.callerName, "Pat Buyer");
    assert.equal(parsed.collectedLead.email, "pat@acmerecycling.com");
    assert.equal(parsed.collectedLead.callbackPhone, "+16015550199");
    assert.equal(parsed.collectedLead.city, "Jackson");
    assert.equal(parsed.collectedLead.taxExempt, false);
    assert.equal(parsed.evaluation.captured_required_quote_fields.result, "failure");
    assert.equal(hasExtractedLeadData(parsed.collectedLead), true);
    assert.equal(fallbackFormType(parsed.collectedLead), "voice_callback");
  });

  it("treats empty hang-up analysis as having no lead data", () => {
    const parsed = parsePostcallAnalysis({
      data_collection_results: {
        inquiry_type: { value: "unknown" },
      },
    });
    assert.equal(hasExtractedLeadData(parsed.collectedLead), false);
  });
});

describe("voice lead follow-up", () => {
  it("syncs Attio and sends the internal alert for a parsed wire quote", async () => {
    const deps = mockDeps();
    const result = await followUpVoiceLead(
      {
        formType: "voice_callback",
        conversationId: "conv_live_123",
        name: "Pat Buyer",
        company: "Acme Recycling",
        phone: "+16015550199",
        topic: WIRE_QUOTE_TOPIC,
      },
      deps
    );

    assert.equal(result.skipped, false);
    assert.equal(result.emailed, true);
    assert.equal(result.synced, true);
    assert.equal(deps.emails.length, 1);
    assert.match(deps.emails[0].subject, /Acme Recycling/);
    const synced = deps.attio[0] as { email?: string; note: { quantity?: string; conversationId?: string; zip?: string } };
    assert.equal(synced.email, "pat@acmerecycling.com");
    assert.equal(synced.note.quantity, "4 pallets");
    assert.equal(synced.note.zip, "39201");
    assert.equal(synced.note.conversationId, "conv_live_123");
  });

  it("never throws when Attio or email fail", async () => {
    const deps = mockDeps({
      sendEmail: async () => {
        throw new Error("resend down");
      },
      syncLeadToAttio: async () => {
        throw new Error("attio down");
      },
    });

    const result = await followUpVoiceLead(
      {
        formType: "service_request",
        name: "Pat Buyer",
        phone: "+16015550199",
        notes: "baler down",
      },
      deps
    );

    assert.equal(result.skipped, false);
    assert.equal(result.emailed, false);
    assert.equal(result.synced, false);
  });

  it("skips obvious synthetic QA calls", async () => {
    const deps = mockDeps();
    const result = await followUpVoiceLead(
      {
        formType: "voice_callback",
        conversationId: "qa_test_001",
        name: "QA Test",
        email: "qa@example.com",
        topic: "WIRE QUOTE | Email: qa@example.com",
      },
      deps
    );
    assert.equal(result.skipped, true);
    assert.equal(deps.emails.length, 0);
    assert.equal(deps.attio.length, 0);
    assert.equal(isSyntheticVoiceCall({ conversationId: "qa_test_001" }), true);
  });

  it("sends an escalation alert without requiring a lead row", async () => {
    const deps = mockDeps();
    const result = await sendVoiceEscalationAlert(
      {
        conversationId: "conv_live_esc",
        phone: "+16015550199",
        reason: "Caller asked for a human",
        urgency: "high",
      },
      deps
    );
    assert.equal(result.emailed, true);
    assert.equal(deps.emails.length, 1);
    assert.match(deps.emails[0].subject, /escalation/);
  });
});

describe("post-call lead deduplication", () => {
  it("reuses a lead already linked on the call conversation", async () => {
    const leadId = await findExistingLeadIdForConversation(
      fakeLookup({
        calls: [{ conversation_id: "conv_live_123", lead_id: "lead_existing" }],
      }),
      "conv_live_123"
    );
    assert.equal(leadId, "lead_existing");
  });

  it("reuses a tool-created lead from the conversation tool log", async () => {
    const leadId = await findExistingLeadIdForConversation(
      fakeLookup({
        calls: [{ conversation_id: "conv_live_123", lead_id: null }],
        voice_tool_log: [
          {
            conversation_id: "conv_live_123",
            tool_name: "schedule_callback",
            status_code: 200,
            response: { lead_id: "lead_tool" },
          },
        ],
      }),
      "conv_live_123"
    );
    assert.equal(leadId, "lead_tool");
  });

  it("reuses a lead whose notes already contain the conversation id", async () => {
    const leadId = await findExistingLeadIdForConversation(
      fakeLookup({
        calls: [{ conversation_id: "conv_live_123", lead_id: null }],
        voice_tool_log: [],
        leads: [{ id: "lead_notes", issue_description: "Topic: callback | Conversation: conv_live_123" }],
      }),
      "conv_live_123"
    );
    assert.equal(leadId, "lead_notes");
  });

  it("returns null when the conversation never created a lead", async () => {
    const leadId = await findExistingLeadIdForConversation(
      fakeLookup({
        calls: [{ conversation_id: "conv_live_999", lead_id: null }],
        voice_tool_log: [],
        leads: [],
      }),
      "conv_live_999"
    );
    assert.equal(leadId, null);
  });
});
