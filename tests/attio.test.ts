import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import {
  buildCompanyValues,
  buildOrderNoteContent,
  buildPersonValues,
  buildQuoteNoteContent,
  formatAttioMarkdownId,
  isFreemailDomain,
  isFreemailEmail,
  resetAttioMissingKeyWarning,
  resolveCompanyMatch,
  findOrCreatePersonByPhone,
  syncLeadToAttio,
  syncOrderToAttio,
} from "../lib/attio";
import { parseTaxExemption } from "../lib/tax-exemption";

const originalKey = process.env.ATTIO_API_KEY;
const originalFetch = globalThis.fetch;

afterEach(() => {
  if (originalKey === undefined) delete process.env.ATTIO_API_KEY;
  else process.env.ATTIO_API_KEY = originalKey;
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
      items: "1211GV62 × 5",
      skus: "1211GV62",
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
    assert.match(orderNote, /1211GV62/);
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
      items: "1211GV62 × 5",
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
        items: "1211GV62 × 5",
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
