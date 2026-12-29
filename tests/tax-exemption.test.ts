import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  buildCustomerOrderEmail,
  buildInternalOrderEmail,
  buildQuoteNotificationEmail,
  orderEmailContextFromMetadata,
} from "../lib/order-emails";
import {
  customerTaxExemptionCallout,
  formatTaxExemptionStatus,
  parseTaxExemption,
  taxExemptionMetadata,
} from "../lib/tax-exemption";

describe("tax-exemption metadata", () => {
  it("never requires the checkbox or optional certificate fields", () => {
    const empty = parseTaxExemption({});
    assert.equal(empty.taxExempt, false);
    assert.equal(empty.taxExemptionId, "");
    assert.equal(empty.taxExemptionState, "");
    assert.deepEqual(taxExemptionMetadata(empty), {
      tax_exempt: "false",
      tax_exemption_id: "",
      tax_exemption_state: "",
    });
  });

  it("passes tax_exempt true plus optional ID, state, and company into Stripe metadata", () => {
    const details = parseTaxExemption({
      taxExempt: true,
      taxExemptionId: "  RS-4419  ",
      taxExemptionState: "tx",
      companyName: "Acme Recycling",
    });
    assert.equal(details.taxExempt, true);
    assert.equal(details.taxExemptionId, "RS-4419");
    assert.equal(details.taxExemptionState, "TX");
    assert.deepEqual(taxExemptionMetadata(details), {
      tax_exempt: "true",
      tax_exemption_id: "RS-4419",
      tax_exemption_state: "TX",
      company_name: "Acme Recycling",
    });
  });

  it("keeps checkout unblocked when the buyer claims exemption without an ID", () => {
    const details = parseTaxExemption({ tax_exempt: "true" });
    assert.equal(details.taxExempt, true);
    assert.equal(taxExemptionMetadata(details).tax_exemption_id, "");
  });
});

describe("tax-exemption email rendering", () => {
  it("asks tax-exempt customers to reply with a PDF certificate", () => {
    const details = parseTaxExemption({
      tax_exempt: "true",
      tax_exemption_id: "RS-4419",
      tax_exemption_state: "TX",
    });
    const callout = customerTaxExemptionCallout(details);
    assert.ok(callout);
    assert.match(callout!, /orders@banditwire.com/);
    assert.match(callout!, /PDF/);
    assert.match(callout!, /RS-4419/);
    assert.match(callout!, /TX/);

    const context = orderEmailContextFromMetadata({
      modeLabel: "One-time order",
      total: "$120.00",
      items: "BW-SL-11GV-12F-62 × 5",
      sessionId: "cs_test_123",
      metadata: taxExemptionMetadata(details),
    });
    const customer = buildCustomerOrderEmail(context);
    assert.match(customer.text, /reply to this email/);
    assert.match(customer.htmlBody, /Tax-exempt purchase/);
  });

  it("omits the customer callout for taxable orders", () => {
    const context = orderEmailContextFromMetadata({
      modeLabel: "One-time order",
      total: "$120.00",
      items: "BW-SL-11GV-12F-62 × 5",
      sessionId: "cs_test_123",
      metadata: { tax_exempt: "false" },
    });
    const customer = buildCustomerOrderEmail(context);
    assert.equal(customerTaxExemptionCallout(context.taxExemption), null);
    assert.doesNotMatch(customer.text, /tax-exemption or resale certificate/);
  });

  it("shows taxable or certificate details on internal and quote emails", () => {
    const taxable = buildInternalOrderEmail(
      orderEmailContextFromMetadata({
        modeLabel: "One-time order",
        total: "$120.00",
        items: "BW-SL-11GV-12F-62 × 5",
        sessionId: "cs_test_123",
        metadata: { tax_exempt: "false" },
      })
    );
    assert.match(taxable.text, /Taxable \/ Not provided/);

    const exempt = parseTaxExemption({
      taxExempt: true,
      taxExemptionId: "RS-4419",
      taxExemptionState: "MS",
    });
    assert.equal(
      formatTaxExemptionStatus(exempt),
      "Requested — awaiting PDF certificate · Certificate ID: RS-4419 · Issuing state: MS"
    );
    const quote = buildQuoteNotificationEmail({
      title: "New Bandit Wire quote request",
      taxExemption: exempt,
      lines: ["Company: Acme Recycling", "Items: 5 x 12 ga ties"],
    });
    assert.match(quote.text, /Certificate ID: RS-4419/);
    assert.match(quote.text, /Issuing state: MS/);
  });
});

describe("checkout session still uses the required Stripe params", () => {
  it("keeps API version and payment method allowlist intact", () => {
    const checkout = readFileSync(new URL("../lib/checkout.ts", import.meta.url), "utf8");
    const stripe = readFileSync(new URL("../lib/stripe.ts", import.meta.url), "utf8");
    assert.match(checkout, /allowed_payment_method_types:\s*\["card", "us_bank_account"\]/);
    assert.match(checkout, /taxExemptionMetadata/);
    assert.match(stripe, /apiVersion:\s*"2026-12-16.endive"/);
  });
});
