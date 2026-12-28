import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { parseWarehouseZips, vendorApplyFieldIssues } from "../lib/vendor-onboarding-shared";
import { validateVendorApplyInput } from "../lib/vendor-onboarding";

const APPLY_PAGE = readFileSync(new URL("../app/vendors/apply/VendorApplyClient.tsx", import.meta.url), "utf8");
const APPLY_ROUTE = readFileSync(new URL("../app/api/vendors/apply/route.ts", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const QUOTE_FORM = readFileSync(new URL("../components/QuoteForm.tsx", import.meta.url), "utf8");
const VENDOR_PRICING = readFileSync(new URL("../app/vendor/pricing/VendorPricingClient.tsx", import.meta.url), "utf8");
const VENDOR_RFQ = readFileSync(new URL("../app/vendor-rfq/[token]/VendorRfqClient.tsx", import.meta.url), "utf8");
const VENDOR_TRACKING = readFileSync(new URL("../app/vendor-tracking/[token]/VendorTrackingClient.tsx", import.meta.url), "utf8");
const VENDOR_PRICING_MAGIC = readFileSync(
  new URL("../app/vendors/pricing/[token]/VendorPricingMagicClient.tsx", import.meta.url),
  "utf8"
);
const SITE_SURVEY = readFileSync(new URL("../app/site-survey/page.tsx", import.meta.url), "utf8");

const filledPacket = {
  legal_name: "Example Wire LLC",
  contact_name: "Pat Seller",
  email: "sales@examplewire.test",
  phone: "312-555-0100",
  remit_email: "ar@examplewire.test",
  payment_terms: "Net 30",
  remittance_method: "ACH",
  warehouse_zips: "16117, 65803, 28630, 64836",
  lead_time_days: "3",
  product_lines: ["Single-Loop Bale Ties", "Auto-Tie Box Wire"],
};

describe("vendor apply submit validation", () => {
  it("keeps submit clickable and names the first missing field instead of a vague commercial helper", () => {
    assert.match(APPLY_PAGE, /noValidate/);
    assert.match(APPLY_PAGE, /disabled=\{busy\}/);
    assert.doesNotMatch(APPLY_PAGE, /disabled=\{busy \|\| !canSubmit\}/);
    assert.doesNotMatch(APPLY_PAGE, /Complete the required commercial and logistics fields to submit/);
    assert.match(APPLY_PAGE, /scrollToFieldIssue/);
    assert.match(APPLY_PAGE, /FormErrorSummary/);
    assert.match(APPLY_PAGE, /vendor-apply-legal-name/);
    assert.match(APPLY_PAGE, /Separate multiple ZIP codes with commas/);
  });

  it("accepts comma-separated warehouse ZIPs and a zero-day lead time", () => {
    assert.deepEqual(parseWarehouseZips("16117, 65803, 28630, 64836"), ["16117", "65803", "28630", "64836"]);
    assert.deepEqual(vendorApplyFieldIssues({ ...filledPacket, lead_time_days: "0" }), []);
    assert.equal(validateVendorApplyInput({ ...filledPacket, warehouse_zips: ["16117", "65803"], lead_time_days: 0 }), null);
  });

  it("names missing top-of-form fields even when commercial fields are filled", () => {
    const issues = vendorApplyFieldIssues({
      ...filledPacket,
      legal_name: "",
      contact_name: "",
      email: "",
      phone: "",
    });
    assert.deepEqual(
      issues.map((issue) => issue.message),
      [
        "Enter the company legal name",
        "Enter the primary sales / orders contact",
        "Enter a valid contact email",
        "Enter the contact phone",
      ]
    );
    assert.equal(issues[0]?.targetId, "vendor-apply-legal-name");
  });

  it("rejects an empty lead time on the server instead of treating it as zero", () => {
    assert.match(APPLY_ROUTE, /lead_time_days: String\(form.get\("lead_time_days"\)/);
    assert.match(
      validateVendorApplyInput({ ...filledPacket, warehouse_zips: ["60601"], lead_time_days: "" }) || "",
      /lead time/i
    );
  });
});

describe("site-wide submit validation", () => {
  it("keeps matching forms clickable and validates on submit", () => {
    for (const source of [QUOTE_BUILDER, QUOTE_FORM, VENDOR_PRICING, VENDOR_RFQ, VENDOR_TRACKING, SITE_SURVEY, VENDOR_PRICING_MAGIC]) {
      assert.match(source, /scrollToFieldIssue|FormErrorSummary/);
    }
    assert.doesNotMatch(VENDOR_PRICING, /disabled=\{!canSubmit/);
    assert.doesNotMatch(VENDOR_RFQ, /disabled=\{busy \|\| !canSubmit\}/);
    assert.doesNotMatch(VENDOR_TRACKING, /disabled=\{busy \|\| !canSubmit\}/);
    assert.doesNotMatch(SITE_SURVEY, /disabled=\{status === "loading" \|\| !form.accuracy_acknowledged\}/);
    assert.match(QUOTE_BUILDER, /scrollToFieldIssue/);
    assert.match(QUOTE_FORM, /noValidate/);
  });
});
