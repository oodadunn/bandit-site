import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  buildCompanyValues,
  buildDealName,
  buildDealNoteContent,
  buildOrderNoteContent,
  buildPersonValues,
  buildQuoteNoteContent,
  dealIntentFromOpsStatus,
  dealValueDollars,
  formatAttioMarkdownId,
  isFreemailDomain,
  isFreemailEmail,
  matchDealStage,
  resetAttioMissingKeyWarning,
  resolveCompanyMatch,
  findOrCreatePersonByPhone,
  syncLeadToAttio,
  syncOrderToAttio,
  syncWireOrderDealToAttio,
} from "../lib/attio";
import { parseTaxExemption } from "../lib/tax-exemption";

const originalKey = process.env.ATTIO_API_KEY;
const originalFetch = globalThis.fetch;
const originalOwner = process.env.ATTIO_DEAL_OWNER;
const originalInbound = process.env.ATTIO_DEAL_STAGE_INBOUND;
const originalQuoted = process.env.ATTIO_DEAL_STAGE_QUOTED;
const originalSigned = process.env.ATTIO_DEAL_STAGE_SIGNED;
const originalWon = process.env.ATTIO_DEAL_STAGE_WON;

afterEach(() => {
  if (originalKey === undefined) delete process.env.ATTIO_API_KEY;
  else process.env.ATTIO_API_KEY = originalKey;
  if (originalOwner === undefined) delete process.env.ATTIO_DEAL_OWNER;
  else process.env.ATTIO_DEAL_OWNER = originalOwner;
  if (originalInbound === undefined) delete process.env.ATTIO_DEAL_STAGE_INBOUND;
  else process.env.ATTIO_DEAL_STAGE_INBOUND = originalInbound;
  if (originalQuoted === undefined) delete process.env.ATTIO_DEAL_STAGE_QUOTED;
  else process.env.ATTIO_DEAL_STAGE_QUOTED = originalQuoted;
  if (originalSigned === undefined) delete process.env.ATTIO_DEAL_STAGE_SIGNED;
  else process.env.ATTIO_DEAL_STAGE_SIGNED = originalSigned;
  if (originalWon === undefined) delete process.env.ATTIO_DEAL_STAGE_WON;
  else process.env.ATTIO_DEAL_STAGE_WON = originalWon;
  globalThis.fetch = originalFetch;
  resetAttioMissingKeyWarning();
});

describe("freemail domain filtering", () => {
  it("treats common consumer mailboxes as freemail", () => {
    for (const domain of ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "aol.com", "proton.me"]) {
      assert.equal(isFreemailDomain(domain), true, domain);
    }
    assert.equal(isFreemailEmail("buyer@gmail.com"), true);
    assert.equal(isFreemailEmail("Buyer@AcmeRecycling.com"), false);
  });

  it("upserts companies by domain for business email and falls back to name for freemail", () => {
    assert.deepEqual(resolveCompanyMatch("pat@acmerecycling.com", "Acme Recycling"), {
      strategy: "domain",
      domain: "acmerecycling.com",
      name: "Acme Recycling",
    });
    assert.deepEqual(resolveCompanyMatch("pat@gmail.com", "Acme Recycling"), {
      strategy: "name",
      name: "Acme Recycling",
    });
    assert.deepEqual(resolveCompanyMatch("pat@gmail.com", ""), { strategy: "skip" });
  });
});

describe("Attio payload builders", () => {
  it("builds standard people and company values without custom attributes", () => {
    const person = buildPersonValues({
      email: "Pat@AcmeRecycling.com",
      name: "Pat Buyer",
      phone: "857-422-6348",
      companyRecordId: "comp_123",
    });
    assert.deepEqual(person.email_addresses, ["pat@acmerecycling.com"]);
    assert.deepEqual(person.name, [{ first_name: "Pat", last_name: "Buyer", full_name: "Pat Buyer" }]);
    assert.equal((person.company as Array<{ target_record_id: string }>)[0]?.target_record_id, "comp_123");
    assert.equal("tax_exempt" in person, false);

    const company = buildCompanyValues({
      strategy: "domain",
      domain: "acmerecycling.com",
      name: "Acme Recycling",
    });
    assert.deepEqual(company, { domains: ["acmerecycling.com"], name: "Acme Recycling" });
  });

  it("summarizes orders and quotes, including tax-exemption status", () => {
    const taxExemption = parseTaxExemption({
      taxExempt: true,
      taxExemptionId: "RS-4419",
      taxExemptionState: "TX",
    });
    const orderNote = buildOrderNoteContent({
      orderType: "one-time",
      items: "BW-SL-11GV-12F-62 × 5",
      skus: "BW-SL-11GV-12F-62",
      quantity: "5",
      bundleTier: "under-pallet",
      totalAmount: "$120.00",
      shippingCity: "Jackson",
      shippingState: "MS",
      checkoutSessionId: "cs_test_123",
      subscriptionId: "sub_live_abc",
      taxExemption,
    });
    assert.match(orderNote, /one-time/);
    assert.match(orderNote, /BW-SL-11GV-12F-62/);
    assert.match(orderNote, /under-pallet/);
    assert.match(orderNote, /Jackson, MS/);
    assert.match(orderNote, /`cs_test_123`/);
    assert.match(orderNote, /`sub_live_abc`/);
    assert.match(orderNote, /Requested — awaiting PDF certificate/);
    assert.match(orderNote, /RS-4419/);

    const quoteNote = buildQuoteNoteContent({
      formType: "wire_quote",
      balerType: "vertical",
      wireSpecs: "5 x 12 ga ties",
      quantity: "5 packages",
      notes: "Need liftgate",
      taxExemption: parseTaxExemption({}),
    });
    assert.match(quoteNote, /vertical/);
    assert.match(quoteNote, /5 x 12 ga ties/);
    assert.match(quoteNote, /Need liftgate/);
    assert.match(quoteNote, /Taxable \/ Not provided/);

    const voiceNote = buildQuoteNoteContent({
      formType: "voice_callback",
      wireSpecs: "12.5 ga galvanized",
      quantity: "4 pallets",
      notes: "call after 3",
      taxExemption: parseTaxExemption({ taxExempt: true }),
      city: "Jackson",
      state: "MS",
      zip: "39201",
      access: "liftgate",
      conversationId: "conv_live_123",
    });
    assert.match(voiceNote, /Jackson, MS, 39201/);
    assert.match(voiceNote, /liftgate/);
    assert.match(voiceNote, /`conv_live_123`/);
  });

  it("wraps underscore-bearing Stripe IDs in backticks so Attio markdown stays literal", () => {
    assert.equal(formatAttioMarkdownId("cs_live_abc123"), "`cs_live_abc123`");
    assert.equal(formatAttioMarkdownId("cs_test_abc123"), "`cs_test_abc123`");
    assert.equal(formatAttioMarkdownId("sub_1QxYz"), "`sub_1QxYz`");
    assert.equal(formatAttioMarkdownId("RS-4419"), "RS-4419");

    const liveNote = buildOrderNoteContent({
      orderType: "one-time",
      items: "BW-SL-11GV-12F-62 × 5",
      checkoutSessionId: "cs_live_51Nabc_def",
      taxExemption: parseTaxExemption({
        taxExempt: true,
        taxExemptionId: "EX_LIVE_99",
        taxExemptionState: "TX",
      }),
    });
    assert.match(liveNote, /Stripe Checkout Session:\*\* `cs_live_51Nabc_def`/);
    assert.match(liveNote, /Certificate ID: `EX_LIVE_99`/);
    assert.doesNotMatch(liveNote, /Stripe Checkout Session:\*\* cs_live_/);
  });
});

describe("Attio graceful no-op", () => {
  it("skips sync and does not call the API when ATTIO_API_KEY is absent", async () => {
    delete process.env.ATTIO_API_KEY;
    let called = 0;
    globalThis.fetch = (async () => {
      called += 1;
      throw new Error("Attio should not be called");
    }) as typeof fetch;

    const order = await syncOrderToAttio({
      email: "pat@acmerecycling.com",
      name: "Pat Buyer",
      companyName: "Acme Recycling",
      note: {
        orderType: "one-time",
        items: "BW-SL-11GV-12F-62 × 5",
        taxExemption: parseTaxExemption({}),
      },
    });
    const lead = await syncLeadToAttio({
      email: "pat@gmail.com",
      name: "Pat Buyer",
      companyName: "Acme Recycling",
      note: {
        formType: "wire_quote",
        taxExemption: parseTaxExemption({ taxExempt: true }),
      },
    });

    assert.equal(order.skipped, true);
    assert.equal(lead.skipped, true);
    assert.equal(called, 0);
  });

  it("skips deal sync and does not call the API when ATTIO_API_KEY is absent", async () => {
    delete process.env.ATTIO_API_KEY;
    let called = 0;
    globalThis.fetch = (async () => {
      called += 1;
      throw new Error("Attio should not be called");
    }) as typeof fetch;

    const deal = await syncWireOrderDealToAttio({
      orderId: "11111111-1111-1111-1111-111111111111",
      companyName: "Acme Recycling",
      customerName: "Pat Buyer",
      email: "pat@acmerecycling.com",
      productSubtotal: 480,
      opsStatus: "quote_requested",
    });

    assert.equal(deal.skipped, true);
    assert.equal(deal.dealId, null);
    assert.equal(called, 0);
  });
});

const WORKSPACE_STAGES = [
  { id: "stage_lead", title: "Lead" },
  { id: "stage_progress", title: "In Progress" },
  { id: "stage_won", title: "Won 🎉", celebrationEnabled: true },
  { id: "stage_lost", title: "Lost" },
];

describe("Attio deal naming, value, and stage mapping", () => {
  it("names deals from the sales order number or a short quote id", () => {
    assert.equal(buildDealName("SO-2026-0007", "Acme Recycling"), "SO-2026-0007 — Acme Recycling");
    assert.equal(
      buildDealName(null, "Acme Recycling", "11111111-1111-1111-1111-111111111111"),
      "Quote 11111111 — Acme Recycling"
    );
  });

  it("uses the wire subtotal first and the delivered total once it is set", () => {
    assert.equal(dealValueDollars({ productSubtotal: 480.5 }), 480.5);
    assert.equal(dealValueDollars({ productSubtotal: 480.5, deliveredTotalCents: 125000 }), 1250);
  });

  it("maps Order-to-Cash statuses onto workspace deal stages without requiring exact names", () => {
    assert.equal(dealIntentFromOpsStatus("quote_requested"), "inbound");
    assert.equal(dealIntentFromOpsStatus("customer_quoted"), "quoted");
    assert.equal(dealIntentFromOpsStatus("sales_order_signed"), "signed");
    assert.equal(dealIntentFromOpsStatus("paid"), "won");
    assert.equal(dealIntentFromOpsStatus("in_transit"), "won");
    assert.equal(dealIntentFromOpsStatus("delivered"), "won");

    assert.equal(matchDealStage(WORKSPACE_STAGES, "inbound")?.title, "Lead");
    assert.equal(matchDealStage(WORKSPACE_STAGES, "quoted")?.title, "In Progress");
    assert.equal(matchDealStage(WORKSPACE_STAGES, "signed")?.title, "In Progress");
    assert.equal(matchDealStage(WORKSPACE_STAGES, "won")?.title, "Won 🎉");
    assert.equal(matchDealStage([{ id: "a", title: "New" }, { id: "b", title: "Proposal" }, { id: "c", title: "Closed Won" }], "quoted")?.title, "Proposal");
    assert.equal(matchDealStage(WORKSPACE_STAGES, "inbound", "In Progress")?.title, "In Progress");
  });

  it("keeps e-sign, payment, and shipment notes free of vendor cost language", () => {
    const note = buildDealNoteContent(
      {
        orderId: "11111111-1111-1111-1111-111111111111",
        salesOrderNumber: "SO-2026-0007",
        companyName: "Acme Recycling",
        customerName: "Pat Buyer",
        deliveredTotalCents: 125000,
        signerName: "Pat Buyer",
        signerTitle: "Plant Manager",
        carrierName: "XPO",
        proBolNumber: "PRO-99",
      },
      "shipped"
    );
    assert.match(note, /SO-2026-0007/);
    assert.match(note, /XPO/);
    assert.match(note, /PRO-99/);
    assert.match(note, /\$1250\.00/);
    assert.doesNotMatch(note, /American Baling|wholesale|25%\s*margin|\/lb/i);
  });
});

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Attio deal upsert", () => {
  it("upserts company and person, creates a deal in the inbound stage, and returns the deal id", async () => {
    process.env.ATTIO_API_KEY = "test-attio-key";
    process.env.ATTIO_DEAL_OWNER = "owner@banditwire.com";
    const calls: Array<{ url: string; method: string; body: unknown }> = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = String(init?.method || "GET");
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, method, body });

      if (url.includes("/objects/companies/records")) {
        return jsonResponse({ data: { id: { record_id: "comp_1" } } });
      }
      if (url.includes("/objects/people/records")) {
        return jsonResponse({ data: { id: { record_id: "person_1" } } });
      }
      if (url.includes("/objects/deals/attributes/stage/statuses")) {
        return jsonResponse({
          data: WORKSPACE_STAGES.map((stage) => ({
            id: { status_id: stage.id },
            title: stage.title,
            celebration_enabled: Boolean(stage.celebrationEnabled),
          })),
        });
      }
      if (url.includes("/objects/deals/records/query")) {
        return jsonResponse({ data: [] });
      }
      if (url.endsWith("/objects/deals/records") && method === "POST") {
        return jsonResponse({ data: { id: { record_id: "deal_1" } } });
      }
      throw new Error(`Unexpected Attio call ${method} ${url}`);
    }) as typeof fetch;

    const result = await syncWireOrderDealToAttio({
      orderId: "11111111-1111-1111-1111-111111111111",
      companyName: "Acme Recycling",
      customerName: "Pat Buyer",
      email: "pat@acmerecycling.com",
      phone: "601-555-0100",
      productSubtotal: 480,
      opsStatus: "quote_requested",
    });

    assert.equal(result.skipped, false);
    assert.equal(result.companyId, "comp_1");
    assert.equal(result.personId, "person_1");
    assert.equal(result.dealId, "deal_1");
    assert.equal(result.stage, "Lead");

    const create = calls.find((call) => call.url.endsWith("/objects/deals/records") && call.method === "POST");
    assert.ok(create);
    const values = (create?.body as { data: { values: Record<string, unknown> } }).data.values;
    assert.equal(values.name, "Quote 11111111 — Acme Recycling");
    assert.equal(values.stage, "Lead");
    assert.equal(values.value, 480);
    assert.equal(values.owner, "owner@banditwire.com");
    assert.deepEqual(values.associated_company, { target_object: "companies", target_record_id: "comp_1" });
    assert.deepEqual(values.associated_people, [{ target_object: "people", target_record_id: "person_1" }]);
    assert.equal(JSON.stringify(calls).includes("test-attio-key"), false);
  });

  it("updates an existing deal value and stage, and writes a payment note", async () => {
    process.env.ATTIO_API_KEY = "test-attio-key";
    process.env.ATTIO_DEAL_OWNER = "owner@banditwire.com";
    const calls: Array<{ url: string; method: string; body: unknown }> = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = String(init?.method || "GET");
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      calls.push({ url, method, body });

      if (url.includes("/objects/companies/records") || url.includes("/objects/people/records")) {
        return jsonResponse({ data: { id: { record_id: url.includes("people") ? "person_1" : "comp_1" } } });
      }
      if (url.includes("/objects/deals/attributes/stage/statuses")) {
        return jsonResponse({
          data: WORKSPACE_STAGES.map((stage) => ({
            id: { status_id: stage.id },
            title: stage.title,
            celebration_enabled: Boolean(stage.celebrationEnabled),
          })),
        });
      }
      if (url.includes("/objects/deals/records/deal_1") && method === "PATCH") {
        return jsonResponse({ data: { id: { record_id: "deal_1" } } });
      }
      if (url.endsWith("/notes") && method === "POST") {
        return jsonResponse({ data: { id: { note_id: "note_1" } } });
      }
      throw new Error(`Unexpected Attio call ${method} ${url}`);
    }) as typeof fetch;

    const result = await syncWireOrderDealToAttio({
      orderId: "11111111-1111-1111-1111-111111111111",
      salesOrderNumber: "SO-2026-0007",
      companyName: "Acme Recycling",
      customerName: "Pat Buyer",
      email: "pat@acmerecycling.com",
      productSubtotal: 480,
      deliveredTotalCents: 125000,
      opsStatus: "paid",
      attioDealId: "deal_1",
      noteEvent: "paid",
    });

    assert.equal(result.dealId, "deal_1");
    assert.equal(result.stage, "Won 🎉");
    assert.deepEqual(result.noteIds, ["note_1"]);
    const patch = calls.find((call) => call.method === "PATCH");
    const values = (patch?.body as { data: { values: Record<string, unknown> } }).data.values;
    assert.equal(values.name, "SO-2026-0007 — Acme Recycling");
    assert.equal(values.stage, "Won 🎉");
    assert.equal(values.value, 1250);
  });

  it("continues without throwing when Attio returns an error", async () => {
    process.env.ATTIO_API_KEY = "test-attio-key";
    globalThis.fetch = (async () => jsonResponse({ message: "unavailable" }, 500)) as typeof fetch;

    const result = await syncWireOrderDealToAttio({
      orderId: "11111111-1111-1111-1111-111111111111",
      companyName: "Acme Recycling",
      email: "pat@acmerecycling.com",
      productSubtotal: 480,
      opsStatus: "quote_requested",
    });

    assert.equal(result.skipped, false);
    assert.equal(result.dealId, null);
  });
});

describe("Attio phone-only people", () => {
  it("creates a person from phone when email is absent and reuses a single phone match", async () => {
    process.env.ATTIO_API_KEY = "test-attio-key";
    const calls: Array<{ path: string; method: string; body?: unknown }> = [];
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      const path = url.replace("https://api.attio.com/v2", "");
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ path, method: String(init?.method || "GET"), body });

      if (path === "/objects/people/records/query") {
        const phone = body?.filter?.phone_numbers;
        if (phone === "+16015550100") {
          return new Response(JSON.stringify({ data: [{ id: { record_id: "person_existing" } }] }), { status: 200 });
        }
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (path === "/objects/people/records" && init?.method === "POST") {
        return new Response(JSON.stringify({ data: { id: { record_id: "person_created" } } }), { status: 200 });
      }
      return new Response(JSON.stringify({}), { status: 200 });
    }) as typeof fetch;

    const existing = await findOrCreatePersonByPhone({ phone: "+16015550100", name: "Pat Buyer" });
    const created = await findOrCreatePersonByPhone({ phone: "+16015550199", name: "New Caller" });
    assert.equal(existing, "person_existing");
    assert.equal(created, "person_created");
    assert.equal(calls.some((call) => call.path === "/objects/people/records" && call.method === "POST"), true);
  });

  it("still syncs a company note for a phone-only lead", async () => {
    process.env.ATTIO_API_KEY = "test-attio-key";
    globalThis.fetch = (async (input, init) => {
      const url = String(input);
      const path = url.replace("https://api.attio.com/v2", "");
      if (path === "/objects/companies/records/query") {
        return new Response(JSON.stringify({ data: [{ id: { record_id: "company_1" } }] }), { status: 200 });
      }
      if (path === "/objects/people/records/query") {
        return new Response(JSON.stringify({ data: [] }), { status: 200 });
      }
      if (path === "/objects/people/records" && init?.method === "POST") {
        return new Response(JSON.stringify({ data: { id: { record_id: "person_phone" } } }), { status: 200 });
      }
      if (path === "/notes") {
        return new Response(JSON.stringify({ data: { id: { note_id: "note_1" } } }), { status: 200 });
      }
      return new Response(JSON.stringify({ data: { id: { record_id: "unused" } } }), { status: 200 });
    }) as typeof fetch;

    const result = await syncLeadToAttio({
      name: "Pat Buyer",
      phone: "+16015550199",
      companyName: "Acme Recycling",
      note: {
        formType: "voice_callback",
        taxExemption: parseTaxExemption({}),
        conversationId: "conv_live_123",
      },
    });
    assert.equal(result.skipped, false);
    assert.equal(result.companyId, "company_1");
    assert.equal(result.personId, "person_phone");
    assert.equal(result.noteIds.length, 2);
  });
});
