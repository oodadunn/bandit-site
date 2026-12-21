import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { EmailPayload } from "../lib/email";
import {
  ingestInboundEmail,
  setVendorPricingSendEmailForTests,
} from "../lib/vendor-pricing";
import {
  buildVendorClarifyingEmail,
  buildVendorConfirmationEmail,
  replySubject,
  vendorAutoReplySkipReason,
  vendorEmailContainsInternalLeak,
} from "../lib/vendor-pricing-emails";
import { reviewVendorParse } from "../lib/vendor-pricing-line-items";
import { parseVendorSubmission } from "../lib/vendor-pricing-parser";
import { resetVendorPricingStoreForTests } from "../lib/vendor-pricing-store";
import { invalidatePublishedRetailCache } from "../lib/published-retail";

const VENDOR_EMAIL = "rates@acmesteel.example";

function sentEmails(): EmailPayload[] {
  return emails;
}

let emails: EmailPayload[] = [];

beforeEach(() => {
  emails = [];
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.RESEND_API_KEY;
  process.env.ALLOWED_VENDOR_EMAILS = VENDOR_EMAIL;
  process.env.ORDER_NOTIFY_EMAIL = "jason@oodaloli.com";
  resetVendorPricingStoreForTests();
  invalidatePublishedRetailCache();
  setVendorPricingSendEmailForTests(async (payload) => {
    emails.push(payload);
    return { ok: true, transport: "log" };
  });
});

afterEach(() => {
  setVendorPricingSendEmailForTests(null);
  resetVendorPricingStoreForTests();
  invalidatePublishedRetailCache();
});

function vendorMail(tag: string): EmailPayload | undefined {
  return sentEmails().find((email) => email.tags?.includes(tag));
}

describe("vendor inbound confirmation emails", () => {
  it("sends a branded confirmation when every parsed item is complete", async () => {
    const result = await ingestInboundEmail({
      senderEmail: `Acme Steel <${VENDOR_EMAIL}>`,
      subject: "January wire rates",
      text: [
        "Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027",
        "part_number,generic,type,description,weight_lb,full_pallet_price_usd,less_than_pallet_price_usd,bundles_per_gaylord",
        "1414GV250,14ga,GV,14 ft,62,84.32,90.52,50",
        "1414GV125,14ga,GV,14 ft,31,42.16,45.26,80",
      ].join("\n"),
    });

    assert.equal(result.ok, true);
    const confirmation = vendorMail("vendor-pricing-confirmation");
    assert.ok(confirmation, "expected a vendor confirmation email");
    assert.equal(confirmation.to, VENDOR_EMAIL);
    assert.equal(confirmation.from, "Bandit Wire Pricing <pricing@banditwire.com>");
    assert.equal(confirmation.replyTo, "orders@banditwire.com");
    assert.equal(confirmation.subject, "Re: January wire rates");
    assert.match(confirmation.text, /14 ga/);
    assert.match(confirmation.text, /14 ft/);
    assert.match(confirmation.text, /Galvanized/);
    assert.match(confirmation.text, /\$90\.52/);
    assert.match(confirmation.text, /2027-01-15/);
    assert.match(confirmation.html, /We received your price update/);
    assert.equal(vendorEmailContainsInternalLeak(confirmation), false);
    assert.doesNotMatch(confirmation.text, /25%|\bmargin\b|\bretail\b|\/admin\/|1\.81|1\.95/i);

    const jason = sentEmails().find((email) => email.tags?.includes("vendor-pricing"));
    assert.ok(jason);
    assert.match(jason.text, /Vendor email: confirmation sent to rates@acmesteel.example/);
  });

  it("asks polite clarifying questions when a line is missing gauge or finish", async () => {
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Updated tie pricing",
      text: "Please update the 14 ft tie line to $1.40.",
    });

    assert.equal(result.ok, true);
    const clarifying = vendorMail("vendor-pricing-clarifying");
    assert.ok(clarifying, "expected a clarifying-questions email");
    assert.equal(clarifying.subject, "Re: Updated tie pricing");
    assert.equal(clarifying.from, "Bandit Wire Pricing <pricing@banditwire.com>");
    assert.match(clarifying.text, /Could you confirm the gauge/);
    assert.match(clarifying.text, /14 ft tie line/);
    assert.doesNotMatch(clarifying.text, /parser|stack|undefined|NaN/i);
    assert.equal(vendorEmailContainsInternalLeak(clarifying), false);

    const jason = sentEmails().find((email) => email.tags?.includes("vendor-pricing"));
    assert.ok(jason);
    assert.match(jason.text, /Vendor email: clarifying questions sent/);
    assert.match(jason.text, /Vendor questions:/);
  });

  it("sends a zero-item fallback asking for a price table", async () => {
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Checking in",
      text: "Hi team, hope you are well. Let us know if you need anything else.",
    });

    assert.equal(result.ok, true);
    const clarifying = vendorMail("vendor-pricing-clarifying");
    assert.ok(clarifying);
    assert.match(clarifying.text, /didn't spot a price table/i);
    assert.match(clarifying.text, /plain text or CSV\/PDF/);
    assert.doesNotMatch(clarifying.text, /error|failed to parse|exception/i);
    assert.equal(vendorEmailContainsInternalLeak(clarifying), false);
  });

  it("does not auto-reply to non-allowlisted senders", async () => {
    const result = await ingestInboundEmail({
      senderEmail: "stranger@example.com",
      subject: "Rates",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb",
    });
    assert.equal(result.ok, false);
    if (!result.ok) assert.equal(result.status, 403);
    assert.equal(sentEmails().length, 0);
  });

  it("does not auto-reply to bounce, auto-responder, or Bandit Wire addresses", async () => {
    process.env.ALLOWED_VENDOR_EMAILS = [
      VENDOR_EMAIL,
      "mailer-daemon@acmesteel.example",
      "noreply@acmesteel.example",
      "pricing@banditwire.com",
    ].join(",");
    resetVendorPricingStoreForTests();

    const autoSubmitted = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Out of office",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb",
      headers: { "Auto-Submitted": "auto-replied" },
    });
    assert.equal(autoSubmitted.ok, true);

    const suppressed = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Automatic reply",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb",
      headers: { "X-Auto-Response-Suppress": "All" },
    });
    assert.equal(suppressed.ok, true);

    const daemon = await ingestInboundEmail({
      senderEmail: "mailer-daemon@acmesteel.example",
      subject: "Undeliverable",
      text: "Full pallet $1.36/lb",
    });
    assert.equal(daemon.ok, true);

    const noreply = await ingestInboundEmail({
      senderEmail: "noreply@acmesteel.example",
      subject: "Do not reply",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb",
    });
    assert.equal(noreply.ok, true);

    const self = await ingestInboundEmail({
      senderEmail: "pricing@banditwire.com",
      subject: "Loop",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb",
    });
    assert.equal(self.ok, true);

    const vendorReplies = sentEmails().filter(
      (email) => email.tags?.includes("vendor-pricing-confirmation") || email.tags?.includes("vendor-pricing-clarifying")
    );
    assert.equal(vendorReplies.length, 0);

    const jasonNotes = sentEmails().filter((email) => email.tags?.includes("vendor-pricing"));
    assert.equal(jasonNotes.length, 5);
    assert.ok(jasonNotes.every((email) => /Vendor email: not sent/.test(email.text)));
  });

  it("still stages the update when RESEND_API_KEY is unset", async () => {
    setVendorPricingSendEmailForTests(null);
    delete process.env.RESEND_API_KEY;
    const result = await ingestInboundEmail({
      senderEmail: VENDOR_EMAIL,
      subject: "Rates",
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027",
    });
    assert.equal(result.ok, true);
  });
});

describe("vendor parse review and email copy", () => {
  it("treats a complete SKU sheet as a clean parse", () => {
    const text = [
      "part_number,weight_lb,full_pallet_price_usd,less_than_pallet_price_usd",
      "1414GV250,62,84.32,90.52",
    ].join("\n");
    const parsed = parseVendorSubmission({ text });
    const review = reviewVendorParse({ text, parsed });
    assert.equal(review.disposition, "clean");
    assert.equal(review.completeItems[0]?.gauge, "14 ga");
    assert.equal(review.completeItems[0]?.length, "14 ft");
    assert.equal(review.completeItems[0]?.finish, "Galvanized");
  });

  it("flags an unusual pallet-rate jump for confirmation", () => {
    const text = "Full pallet $1.80/lb, less than pallet $1.90/lb";
    const parsed = parseVendorSubmission({ text });
    const review = reviewVendorParse({
      text,
      parsed,
      flags: [{ code: "full_pallet_swing", message: "Full-pallet cost moved 36.4% versus the last approved rate." }],
    });
    assert.equal(review.disposition, "partial");
    assert.ok(review.questions.some((question) => /confirm this update/i.test(question)));
  });

  it("builds Re: subjects without duplicating the prefix", () => {
    assert.equal(replySubject("January rates"), "Re: January rates");
    assert.equal(replySubject("Re: January rates"), "Re: January rates");
  });

  it("skips auto-replies for loop-prone senders and headers", () => {
    assert.equal(vendorAutoReplySkipReason({ senderEmail: "mailer-daemon@example.com" }), "Bounce or no-reply sender.");
    assert.equal(vendorAutoReplySkipReason({ senderEmail: "noreply@vendor.com" }), "Bounce or no-reply sender.");
    assert.equal(vendorAutoReplySkipReason({ senderEmail: "orders@banditwire.com" }), "Bandit Wire address.");
    assert.equal(
      vendorAutoReplySkipReason({ senderEmail: VENDOR_EMAIL, headers: { "auto-submitted": "auto-generated" } }),
      "Auto-Submitted header."
    );
    assert.equal(vendorAutoReplySkipReason({ senderEmail: VENDOR_EMAIL, headers: { "auto-submitted": "no" } }), null);
  });

  it("never puts retail, margin, or admin URLs in vendor-facing copy", () => {
    const vendor = {
      id: "v1",
      vendor_name: "Acme Steel",
      contact_name: "Pat",
      allowed_emails: [VENDOR_EMAIL],
      active: true,
      notes: null,
    };
    const parsed = parseVendorSubmission({
      text: "Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027",
    });
    const review = reviewVendorParse({ text: "Full pallet $1.36/lb, less than pallet $1.46/lb effective 1/15/2027", parsed });
    const confirmation = buildVendorConfirmationEmail({
      vendor,
      to: VENDOR_EMAIL,
      subject: "Rates",
      review,
    });
    const clarifying = buildVendorClarifyingEmail({
      vendor,
      to: VENDOR_EMAIL,
      subject: "Rates",
      review: { ...review, disposition: "empty", completeItems: [], questions: [] },
    });
    assert.equal(vendorEmailContainsInternalLeak(confirmation), false);
    assert.equal(vendorEmailContainsInternalLeak(clarifying), false);
  });
});
