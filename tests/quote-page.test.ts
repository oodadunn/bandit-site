import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getBoxWire, getStumpSpool, getWireSku } from "../lib/wire-catalog";
import {
  clampQuoteQuantity,
  getQuoteProduct,
  quoteFamilyFromParams,
} from "../lib/quote-products";
import { priceForQuantity } from "../lib/pricing";
import { productImageForWireItems } from "../lib/email";
import { isDirectCheckoutEnabled } from "../lib/direct-checkout";

const QUOTE_PAGE = readFileSync(new URL("../app/quote/page.tsx", import.meta.url), "utf8");
const QUOTE_LAYOUT = readFileSync(new URL("../app/quote/layout.tsx", import.meta.url), "utf8");
const QUOTE_BUILDER = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
const QUOTE_THANK_YOU = readFileSync(new URL("../app/quote/thank-you/page.tsx", import.meta.url), "utf8");
const QUOTE_THANK_YOU_VIEW = readFileSync(new URL("../components/QuoteThankYou.tsx", import.meta.url), "utf8");
const WIRE_ORDER = readFileSync(new URL("../app/wire/order/page.tsx", import.meta.url), "utf8");
const STUMP_PAGE = readFileSync(new URL("../app/wire/stump/page.tsx", import.meta.url), "utf8");
const HORIZONTAL_CARDS = readFileSync(new URL("../components/HorizontalCatalogCards.tsx", import.meta.url), "utf8");
const ADDRESS_AUTOFILL = readFileSync(new URL("../components/AddressAutofill.tsx", import.meta.url), "utf8");
const ADDRESS_FIELDS = readFileSync(new URL("../components/UsAddressFields.tsx", import.meta.url), "utf8");
const QUOTE_FORM = readFileSync(new URL("../components/QuoteForm.tsx", import.meta.url), "utf8");
const SITE_SURVEY = readFileSync(new URL("../app/site-survey/page.tsx", import.meta.url), "utf8");
const REORDER_PAGE = readFileSync(new URL("../app/reorder/page.tsx", import.meta.url), "utf8");

const FORBIDDEN = [
  /jason@oodaloli\.com/i,
  /Hattiesburg,\s*MS/i,
  /601-447-7987/,
  /American Baling Products/i,
  /Amanda/,
  /24\/7 Dispatch/,
  /baler-down/i,
  /technicians on-site/i,
  /wholesale/i,
  /25%\s*margin/i,
  /\$\/lb/i,
];

describe("/quote Order-to-Cash wiring", () => {
  it("uses WireQuoteBuilder and the live /api/quote flow instead of the legacy lead form", () => {
    assert.match(QUOTE_PAGE, /WireQuoteBuilder/);
    assert.match(QUOTE_PAGE, /includeHorizontalWire/);
    assert.doesNotMatch(QUOTE_PAGE, /QuoteForm/);
    assert.doesNotMatch(QUOTE_PAGE, /lead-webhook/);
    assert.match(QUOTE_BUILDER, /fetch\("\/api\/quote"/);
    assert.match(WIRE_ORDER, /WireQuoteBuilder/);
    assert.match(WIRE_ORDER, /includeHorizontalWire/);
  });

  it("keeps the /quote canonical URL and stump deep links", () => {
    assert.match(QUOTE_PAGE, /canonical:\s*"\/quote"/);
    assert.match(QUOTE_LAYOUT, /canonical:\s*"\/quote"/);
    assert.match(QUOTE_PAGE, /params\.service/);
    assert.match(QUOTE_PAGE, /params\.sku/);
    assert.match(STUMP_PAGE, /StemWireCatalogCards/);
    assert.match(HORIZONTAL_CARDS, /\/quote\?service=stump&sku=/);
    assert.match(HORIZONTAL_CARDS, /\/quote\?service=box&sku=/);
  });

  it("replaces legacy baler-dispatch copy with wire-forward Bandit Wire LLC copy", () => {
    for (const source of [QUOTE_PAGE, QUOTE_LAYOUT]) {
      assert.match(source, /single-loop/i);
      assert.match(source, /stump/i);
      assert.match(source, /box wire/i);
      assert.match(source, /freight-included/i);
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern, `quote surface matched ${pattern}`);
      }
    }
    assert.match(QUOTE_PAGE, /857-422-6348|BRAND\.phoneDisplay/);
    assert.match(QUOTE_PAGE, /quotes@banditwire\.com/);
    assert.match(QUOTE_PAGE, /orders@banditwire\.com/);
  });

  it("uses accurate loading-dock and liftgate delivery copy", () => {
    for (const source of [QUOTE_PAGE, QUOTE_BUILDER, WIRE_ORDER, QUOTE_THANK_YOU_VIEW]) {
      assert.doesNotMatch(source, /(?:your |to )dock or liftgate/i);
    }
    assert.match(QUOTE_PAGE, /Loading dock or liftgate delivery/);
    assert.match(QUOTE_PAGE, /loading dock or need liftgate delivery/);
    assert.match(QUOTE_BUILDER, /Liftgate delivery/);
  });

  it("puts street address above city, state, and ZIP and wires Mapbox autocomplete", () => {
    const streetAt = ADDRESS_FIELDS.indexOf("Street Address");
    const cityAt = ADDRESS_FIELDS.indexOf("cityLabel = \"City\"");
    const stateAt = ADDRESS_FIELDS.indexOf("stateLabel = \"State\"");
    const zipAt = ADDRESS_FIELDS.indexOf("zipLabel = \"ZIP\"");
    assert.ok(streetAt > 0 && cityAt > 0 && stateAt > cityAt && zipAt > stateAt);
    assert.match(ADDRESS_FIELDS, /sm:grid-cols-3 gap-4/);
    assert.match(ADDRESS_FIELDS, /AddressAutofill/);
    assert.match(ADDRESS_FIELDS, /fillMode="street"/);
    assert.match(QUOTE_BUILDER, /UsAddressFields/);
    assert.match(QUOTE_BUILDER, /zipLabel="Shipping ZIP"/);
    assert.match(QUOTE_FORM, /UsAddressFields/);
    assert.match(SITE_SURVEY, /UsAddressFields/);
    assert.match(REORDER_PAGE, /restoreLastOrder/);
    assert.match(ADDRESS_AUTOFILL, /NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN|getMapboxAccessToken/);
    assert.match(ADDRESS_AUTOFILL, /country", "US"/);
    assert.match(ADDRESS_AUTOFILL, /address,place/);
  });

  it("keeps a sticky desktop cart rail and a nowrap quantity stepper", () => {
    assert.match(QUOTE_BUILDER, /lg:sticky lg:top-24/);
    assert.match(QUOTE_BUILDER, /lg:grid-cols-\[minmax\(0,1fr\)_minmax\(300px,360px\)\]/);
    assert.match(QUOTE_BUILDER, /QuantityStepper/);
    assert.match(QUOTE_BUILDER, /Add at least one wire SKU to your cart to request a quote|quoteSubmitIssues/);
    const stepper = readFileSync(new URL("../components/QuantityStepper.tsx", import.meta.url), "utf8");
    assert.match(stepper, /flex-nowrap/);
  });

  it("sends successful quote requests to a full-length thank-you page", () => {
    assert.match(QUOTE_BUILDER, /\/quote\/thank-you/);
    assert.doesNotMatch(QUOTE_BUILDER, /Delivered quote request received/);
    assert.match(QUOTE_THANK_YOU, /Thanks for Your Quote Request|QuoteThankYou/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Thanks for Your Quote Request/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Request Summary/);
    assert.match(QUOTE_THANK_YOU_VIEW, /What Happens Next/);
    assert.match(QUOTE_THANK_YOU_VIEW, /md:grid-cols-3/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Step \{item\.step\}|Step 1/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Truck/);
    assert.match(QUOTE_THANK_YOU_VIEW, /FileCheck/);
    assert.match(QUOTE_THANK_YOU_VIEW, /CreditCard/);
    assert.doesNotMatch(QUOTE_THANK_YOU_VIEW, /FreightDockIcon|QuoteSignatureIcon|PaymentTrackingIcon/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Submit Another Quote/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Browse Single-Loop Wire/);
    assert.match(QUOTE_THANK_YOU_VIEW, /Back to Home/);
    assert.match(QUOTE_THANK_YOU_VIEW, /CreateAccountCard/);
    assert.match(QUOTE_THANK_YOU_VIEW, /BRAND\.email/);
    assert.match(QUOTE_THANK_YOU_VIEW, /BRAND\.phoneDisplay/);
    for (const pattern of FORBIDDEN) {
      assert.doesNotMatch(QUOTE_THANK_YOU, pattern, `thank-you page matched ${pattern}`);
      assert.doesNotMatch(QUOTE_THANK_YOU_VIEW, pattern, `thank-you view matched ${pattern}`);
    }
  });
});

describe("quote product catalog", () => {
  it("resolves single-loop, stump, and box wire into Order-to-Cash quote items", () => {
    const tie = getQuoteProduct("BW-SL-14GV-14F-125");
    const spool = getQuoteProduct("BW-ST-11HT-1800");
    const box = getQuoteProduct("BW-BX-11BA-100");
    assert.equal(tie?.kind, "single-loop");
    assert.equal(tie?.minQty, 5);
    assert.equal(spool?.kind, "stump");
    assert.equal(spool?.minQty, 1);
    assert.equal(box?.kind, "box");
    assert.equal(box?.packageLabel, "100 lb carton · 36 / skid");
    assert.ok(getWireSku("BW-SL-14GV-14F-125"));
    assert.ok(getStumpSpool("BW-ST-11HT-1800"));
    assert.ok(getBoxWire("BW-BX-12BA-100"));
    assert.ok(getBoxWire("BW-BX-10BA-50"));
    assert.equal(priceForQuantity("BW-ST-11HT-1800", 1, null), null);
    assert.equal(priceForQuantity("BW-BX-11BA-100", 2, null), 139.33);
    assert.equal(priceForQuantity("BW-ST-10BA-1800", 1, null), 2215.2);
  });

  it("honors stump and box deep-link families without breaking catalog SKUs", () => {
    assert.equal(quoteFamilyFromParams({ service: "stump" }), "stump");
    assert.equal(quoteFamilyFromParams({ sku: "BW-ST-10BA-1800" }), "stump");
    assert.equal(quoteFamilyFromParams({ service: "box" }), "box");
    assert.equal(quoteFamilyFromParams({ sku: "BW-BX-12BA-100" }), "box");
    assert.equal(quoteFamilyFromParams({ sku: "BW-SL-14GV-14F-125" }), "single-loop");
    assert.equal(clampQuoteQuantity("single-loop", 1), 5);
    assert.equal(clampQuoteQuantity("stump", 1), 1);
  });

  it("uses the stump/box email image for box wire SKUs", () => {
    assert.match(productImageForWireItems([{ sku: "BW-BX-11BA-100" }]).src, /wire-pallet-stump-shipping/);
    assert.match(productImageForWireItems([{ sku: "BW-SL-13GV-14F-125" }]).src, /single-loop-bundle-on-pallet\.jpg/);
  });
});

describe("quote-only storefront", () => {
  it("keeps direct checkout off unless the public flag is exactly true", () => {
    const original = process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    assert.equal(isDirectCheckoutEnabled(), false);
    if (original === undefined) delete process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED;
    else process.env.NEXT_PUBLIC_DIRECT_CHECKOUT_ENABLED = original;
  });
});
