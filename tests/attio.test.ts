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
