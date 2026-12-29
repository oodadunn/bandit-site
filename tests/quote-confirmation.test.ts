import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseMapboxAddressFeature, normalizeUsStateCode } from "../lib/mapbox";
import {
  formatDeliveryAddress,
  quoteReferenceFromOrderId,
  receivingLabel,
} from "../lib/quote-confirmation";
import { LTL_FREIGHT_QUOTE_COPY } from "../lib/direct-checkout";
import { FREIGHT_CHECKOUT_NOTE } from "../lib/pricing";
import { buildCustomerQuoteConfirmationEmail } from "../lib/wire-quote";

describe("quote confirmation helpers", () => {
  it("builds a short BW reference from a UUID instead of showing the raw id", () => {
    assert.equal(quoteReferenceFromOrderId("7f05facc-2107-4e04-bfee-f4e65c57cd87"), "BW-7F05FACC");
    assert.equal(quoteReferenceFromOrderId(null), "BW-PENDING");
  });

  it("formats delivery address and receiving labels", () => {
    assert.equal(
      formatDeliveryAddress({
        deliveryAddress: "100 Main St",
        deliveryCity: "Tulsa",
        deliveryState: "OK",
        deliveryZip: "74103",
      }),
      "100 Main St, Tulsa, OK 74103"
    );
    assert.equal(receivingLabel("liftgate"), "Liftgate delivery");
    assert.equal(receivingLabel("commercial_dock"), "Loading dock");
  });
});

describe("accurate freight receiving copy", () => {
  it("describes loading dock delivery and liftgate service without implying the customer owns a liftgate", () => {
    for (const copy of [LTL_FREIGHT_QUOTE_COPY, FREIGHT_CHECKOUT_NOTE]) {
      assert.match(copy, /loading dock/i);
      assert.match(copy, /liftgate delivery/i);
      assert.doesNotMatch(copy, /dock or liftgate/i);
    }
    const email = buildCustomerQuoteConfirmationEmail({
      customerName: "Alex Rivera",
      company: "Rivera Recycling",
      zip: "74103",
      receiving: "liftgate",
      summary: "5 x BW-SL-13GV-14F-125",
      fulfillment: "one_time",
      orderId: "7f05facc-2107-4e04-bfee-f4e65c57cd87",
    });
    assert.match(email.text, /loading dock/);
    assert.match(email.text, /liftgate delivery/);
    assert.doesNotMatch(email.text, /dock or liftgate/);
  });
});

describe("Mapbox address parsing", () => {
  it("normalizes US state names and codes to 2-letter abbreviations", () => {
    assert.equal(normalizeUsStateCode("Mississippi"), "MS");
    assert.equal(normalizeUsStateCode("ms"), "MS");
    assert.equal(normalizeUsStateCode("US-OK"), "OK");
  });

  it("fills street, city, state, and ZIP from a Search Box retrieve feature", () => {
    const parts = parseMapboxAddressFeature({
      properties: {
        address: "100 Main St",
        full_address: "100 Main St, Tulsa, Oklahoma 74103, United States",
        context: {
          place: { name: "Tulsa" },
          region: { name: "Oklahoma", region_code: "OK" },
          postcode: { name: "74103" },
        },
      },
    });
    assert.deepEqual(parts, {
      full_address: "100 Main St, Tulsa, Oklahoma 74103, United States",
      street: "100 Main St",
      city: "Tulsa",
      state: "OK",
      zip: "74103",
    });
  });
});
