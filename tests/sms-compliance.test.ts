import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  SMS_OPT_IN_LABEL,
  SMS_PRIVACY_NON_SHARING_CLAUSE,
  appendSmsOptInToNotes,
  parseSmsOptIn,
} from "../lib/sms-compliance";

const FORM_SURFACES = [
  "components/QuoteForm.tsx",
  "components/WireQuoteBuilder.tsx",
  "app/vendors/apply/VendorApplyClient.tsx",
  "app/partners/page.tsx",
  "app/site-survey/page.tsx",
];

const PRIVACY = readFileSync(new URL("../app/privacy/page.tsx", import.meta.url), "utf8");
const TERMS = readFileSync(new URL("../app/terms/page.tsx", import.meta.url), "utf8");
const FOOTER = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
const CHECKBOX = readFileSync(new URL("../components/SmsOptInCheckbox.tsx", import.meta.url), "utf8");
const BRAND = readFileSync(new URL("../lib/brand.ts", import.meta.url), "utf8");

const FORBIDDEN = [
  /Hattiesburg,\s*MS/i,
  /Hattiesburg/i,
  /39401/,
  /39402/,
  /Woodland Hills/i,
  /jason@oodaloli\.com/i,
  /601-447-7987/,
];

describe("A2P 10DLC SMS compliance", () => {
  it("keeps the optional SMS checkbox unchecked by default and never required", () => {
    assert.match(CHECKBOX, /type="checkbox"/);
    assert.match(CHECKBOX, /checked=\{checked\}/);
    assert.doesNotMatch(CHECKBOX, /required=/);
    assert.doesNotMatch(CHECKBOX, /defaultChecked/);
    assert.match(CHECKBOX, /Privacy Policy/);
    assert.match(CHECKBOX, /Terms of Service/);
    assert.match(CHECKBOX, /href="\/privacy"/);
    assert.match(CHECKBOX, /href="\/terms"/);
    assert.equal(
      SMS_OPT_IN_LABEL,
      "I agree to receive SMS text messages from Bandit Wire LLC regarding quotes, orders, delivery updates, and customer support. Message frequency varies. Msg & data rates may apply. Reply STOP to opt out or HELP for help."
    );
  });

  it("adds the SMS consent checkbox to every phone-collecting public form", () => {
    for (const file of FORM_SURFACES) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      assert.match(source, /SmsOptInCheckbox/, `${file} is missing SmsOptInCheckbox`);
      assert.match(source, /smsOptIn|sms_opt_in/, `${file} is missing sms opt-in state`);
    }
    const quoteBuilder = readFileSync(new URL("../components/WireQuoteBuilder.tsx", import.meta.url), "utf8");
    assert.match(quoteBuilder, /checkout-sms-opt-in/);
    assert.match(quoteBuilder, /quote-sms-opt-in/);
  });

  it("puts the carrier-required SMS language on Privacy and Terms", () => {
    assert.match(PRIVACY, /SMS \/ Mobile Messaging/);
    assert.match(PRIVACY, /SMS_PRIVACY_NON_SHARING_CLAUSE/);
    assert.equal(
      SMS_PRIVACY_NON_SHARING_CLAUSE,
      "No mobile information, phone numbers, or SMS opt-in consent data will be shared with third parties or affiliates for marketing or promotional purposes. Information sharing to subcontractors in support services, such as customer service or delivery notifications, is permitted. All other use case categories exclude text messaging originator opt-in data and consent; this information will not be shared with any third parties."
    );
    assert.doesNotMatch(PRIVACY, /By providing your mobile phone number and submitting a form/);
    assert.match(PRIVACY, /https:\/\/www\.banditwire\.com|BRAND\.siteUrl/);
    assert.match(PRIVACY, /support@banditwire\.com|BRAND\.supportEmail/);
    assert.match(PRIVACY, /\+1 \(857\) 422-6348|BRAND\.phoneDisplayIntl/);

    assert.match(TERMS, /Bandit Wire LLC/);
    assert.match(TERMS, /quote follow-ups/);
    assert.match(TERMS, /order confirmations/);
    assert.match(TERMS, /shipping and delivery updates/);
    assert.match(TERMS, /vendor and logistics coordination/);
    assert.match(TERMS, /customer support/);
    assert.match(TERMS, /Message frequency varies/);
    assert.match(TERMS, /Msg &amp; data rates may apply/);
    assert.match(TERMS, /STOP/);
    assert.match(TERMS, /HELP/);
    assert.match(TERMS, /support@banditwire\.com|BRAND\.supportEmail/);
    assert.match(TERMS, /\+1 \(857\) 422-6348|BRAND\.phoneDisplayIntl/);
    assert.match(TERMS, /Carriers are not liable/);
    assert.match(TERMS, /href="\/privacy"/);

    assert.match(FOOTER, /href="\/privacy"/);
    assert.match(FOOTER, /href="\/terms"/);
  });

  it("keeps forbidden personal or local identifiers off legal pages and SMS forms", () => {
    for (const source of [PRIVACY, TERMS, CHECKBOX, BRAND, FOOTER]) {
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern, `matched ${pattern}`);
      }
    }
    for (const file of FORM_SURFACES) {
      const source = readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
      for (const pattern of FORBIDDEN) {
        assert.doesNotMatch(source, pattern, `${file} matched ${pattern}`);
      }
    }
  });

  it("parses optional consent and records it in notes without requiring a new column", () => {
    assert.equal(parseSmsOptIn(true), true);
    assert.equal(parseSmsOptIn("true"), true);
    assert.equal(parseSmsOptIn("on"), true);
    assert.equal(parseSmsOptIn(false), false);
    assert.equal(parseSmsOptIn(undefined), false);
    assert.equal(appendSmsOptInToNotes("Need liftgate", true), "Need liftgate\nSMS opt-in: yes");
    assert.equal(appendSmsOptInToNotes("", false), "SMS opt-in: no");
    assert.equal(appendSmsOptInToNotes("SMS opt-in: no", true), "SMS opt-in: yes");
  });
});
