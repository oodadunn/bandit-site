import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  applyAddressAutofillSelection,
  canSubmitQuote,
  quoteSubmitHelperText,
  quoteSubmitIssues,
} from "../lib/quote-submit";

const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const ADDRESS_FIELDS = readFileSync(new URL("../components/UsAddressFields.tsx", import.meta.url), "utf8");

const filledForm = {
  customer_name: "Jason Dunn",
  company: "Dunn Manufacturing Inc",
  email: "jasontdunn@gmail.com",
  delivery_address: "306 Chevy Chase Drive",
  delivery_city: "Hattiesburg",
  delivery_state: "MS",
  delivery_zip: "39401",
};

describe("quote submit readiness", () => {
  it("keeps Request Delivered Quote blocked only with a named reason when the cart is empty", () => {
    const issues = quoteSubmitIssues({ itemCount: 0, form: filledForm });
    assert.equal(issues[0]?.message, "Add at least one wire SKU to your cart to request a quote");
    assert.equal(canSubmitQuote({ itemCount: 0, form: filledForm }), false);
    assert.match(quoteSubmitHelperText(issues), /Add at least one wire SKU/);
  });

  it("enables submit after Mapbox fills street, city, state, and ZIP and the cart has a SKU", () => {
    const autofilled = applyAddressAutofillSelection(
      { street: "306 Chevy", city: "", state: "", zip: "" },
      {
        street: "306 Chevy Chase Drive",
        full_address: "306 Chevy Chase Drive, Hattiesburg, Mississippi 39401, United States",
        city: "Hattiesburg",
        state: "MS",
        zip: "39401-1234",
      }
    );
    assert.deepEqual(autofilled, {
      street: "306 Chevy Chase Drive",
      city: "Hattiesburg",
      state: "MS",
      zip: "39401",
    });
    assert.equal(
      canSubmitQuote({
        itemCount: 1,
        form: {
          ...filledForm,
          delivery_address: autofilled.street,
          delivery_city: autofilled.city,
          delivery_state: autofilled.state,
          delivery_zip: autofilled.zip,
        },
      }),
      true
    );
  });

  it("names each missing required field instead of failing silently", () => {
    const issues = quoteSubmitIssues({
      itemCount: 1,
      form: { ...filledForm, company: "  ", email: "not-an-email", delivery_zip: "" },
    });
    assert.deepEqual(
      issues.map((issue) => issue.message),
      ["Enter a company name", "Enter a valid email", "Enter a shipping ZIP"]
    );
  });

  it("lets the customer click submit and explains an empty cart in the builder", () => {
    assert.doesNotMatch(QUOTE_BUILDER, /disabled=\{status === "loading" \|\| status === "success" \|\| selected\.length === 0\}/);
    assert.match(QUOTE_BUILDER, /quoteSubmitIssues/);
    assert.match(QUOTE_BUILDER, /Your quote cart is empty/);
    assert.match(QUOTE_BUILDER, /submitHelper/);
    assert.match(QUOTE_BUILDER, /setStatus\("idle"\)/);
    assert.match(ADDRESS_FIELDS, /applyAddressAutofillSelection/);
  });
});
