import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import type Stripe from "stripe";
import {
  checkoutSessionPaymentReady,
  handleCheckoutWebhookSession,
  type CheckoutFulfillmentDeps,
} from "../lib/checkout-fulfillment";
import {
  getCheckoutFulfillmentStep,
  resetCheckoutFulfillmentStoreForTests,
} from "../lib/checkout-fulfillment-store";
import {
  createPurchaseOrderFromCheckoutSession,
  resetPurchaseOrderStoreForTests,
} from "../lib/purchase-orders";

function checkoutSession(overrides: Partial<Stripe.Checkout.Session> = {}): Stripe.Checkout.Session {
  return {
    id: "cs_test_ach_123",
    object: "checkout.session",
    mode: "payment",
    payment_status: "unpaid",
    amount_total: 12000,
    customer_email: "pat@acmerecycling.com",
    customer_details: {
      email: "pat@acmerecycling.com",
      name: "Pat Buyer",
      phone: "601-555-0100",
    },
    metadata: {
      items: JSON.stringify([{ sku: "BW-SL-11GV-12F-62", quantity: 5, tier: "under_pallet" }]),
      sku: "BW-SL-11GV-12F-62",
      quantity: "5",
      bundle_tier: "under_pallet",
      cadence: "one_time",
    },
    collected_information: {
      shipping_details: {
        name: "Pat Buyer",
        address: {
          line1: "100 Main St",
          city: "Atlanta",
          state: "GA",
          postal_code: "30303",
          country: "US",
        },
      },
    },
    ...overrides,
  } as Stripe.Checkout.Session;
}

function mockDeps() {
  const emails: Array<{ to: string | string[]; subject: string; tags?: string[] }> = [];
  const attioNotes: string[] = [];
  const poSessions: string[] = [];
  const notifiedPos: string[] = [];

  const deps: CheckoutFulfillmentDeps = {
    retrieveSession: async () => null,
    sendEmail: async (payload) => {
      emails.push({ to: payload.to, subject: payload.subject, tags: payload.tags });
      return { ok: true, transport: "log" };
    },
    syncOrderToAttio: async (input) => {
      attioNotes.push(input.note.checkoutSessionId || "");
      return { skipped: false, personId: "person_1", companyId: "company_1", noteIds: ["note_1"] };
    },
    createPurchaseOrderFromCheckoutSession: async (session) => {
      poSessions.push(session.id);
      return {
        created: poSessions.filter((id) => id === session.id).length === 1,
        order: { po_number: "BW-PO-2026-0001" },
      } as Awaited<ReturnType<CheckoutFulfillmentDeps["createPurchaseOrderFromCheckoutSession"]>>;
    },
    notifyAdminOfDraftPurchaseOrder: async (po) => {
      notifiedPos.push(po.po_number);
    },
  };

  return { deps, emails, attioNotes, poSessions, notifiedPos };
}

describe("ACH checkout payment readiness", () => {
  it("treats paid and no_payment_required sessions as ready to fulfill", () => {
    assert.equal(checkoutSessionPaymentReady({ payment_status: "paid" }), true);
    assert.equal(checkoutSessionPaymentReady({ payment_status: "no_payment_required" }), true);
    assert.equal(checkoutSessionPaymentReady({ payment_status: "unpaid" }), false);
  });
});

describe("checkout webhook fulfillment", () => {
  beforeEach(() => {
    resetCheckoutFulfillmentStoreForTests();
    resetPurchaseOrderStoreForTests();
  });

  it("does not fulfill, email, sync Attio, or create a PO while ACH is unpaid", async () => {
    const { deps, emails, attioNotes, poSessions } = mockDeps();
    const result = await handleCheckoutWebhookSession(
      "checkout.session.completed",
      checkoutSession({ payment_status: "unpaid" }),
      deps
    );

    assert.equal(result.action, "pending");
    assert.equal(emails.length, 0);
    assert.equal(attioNotes.length, 0);
    assert.equal(poSessions.length, 0);
    const pending = await getCheckoutFulfillmentStep("cs_test_ach_123", "pending_payment_recorded");
    assert.equal(pending?.status, "completed");
  });

  it("runs the paid pipeline once ACH async payment succeeds", async () => {
    const { deps, emails, attioNotes, poSessions, notifiedPos } = mockDeps();
    await handleCheckoutWebhookSession("checkout.session.completed", checkoutSession({ payment_status: "unpaid" }), deps);

    const result = await handleCheckoutWebhookSession(
      "checkout.session.async_payment_succeeded",
      checkoutSession({ payment_status: "paid" }),
      deps
    );

    assert.equal(result.action, "fulfilled");
    assert.equal(emails.length, 2);
    assert.match(emails[0]?.subject || "", /order confirmation/);
    assert.match(emails[1]?.subject || "", /fulfillment/);
    assert.deepEqual(attioNotes, ["cs_test_ach_123"]);
    assert.deepEqual(poSessions, ["cs_test_ach_123"]);
    assert.deepEqual(notifiedPos, ["BW-PO-2026-0001"]);
  });

  it("fulfills immediately when checkout.session.completed is already paid", async () => {
    const { deps, emails, poSessions } = mockDeps();
    const result = await handleCheckoutWebhookSession(
      "checkout.session.completed",
      checkoutSession({ id: "cs_test_card_1", payment_status: "paid" }),
      deps
    );
    assert.equal(result.action, "fulfilled");
    assert.equal(emails.length, 2);
    assert.deepEqual(poSessions, ["cs_test_card_1"]);
  });

  it("does not double-send emails, Attio notes, or PO drafts on webhook retries", async () => {
    const { deps, emails, attioNotes, poSessions, notifiedPos } = mockDeps();
    const paid = checkoutSession({ payment_status: "paid" });

    await handleCheckoutWebhookSession("checkout.session.completed", paid, deps);
    await handleCheckoutWebhookSession("checkout.session.completed", paid, deps);
    await handleCheckoutWebhookSession("checkout.session.async_payment_succeeded", paid, deps);

    assert.equal(emails.length, 2);
    assert.equal(attioNotes.length, 1);
    assert.equal(poSessions.length, 1);
    assert.equal(notifiedPos.length, 1);
  });

  it("notifies ORDER_NOTIFY_EMAIL when ACH payment fails and does not create a PO", async () => {
    const { deps, emails, attioNotes, poSessions } = mockDeps();
    const result = await handleCheckoutWebhookSession(
      "checkout.session.async_payment_failed",
      checkoutSession({ payment_status: "unpaid" }),
      deps
    );

    assert.equal(result.action, "failed_notified");
    assert.equal(emails.length, 1);
    assert.match(emails[0]?.subject || "", /ACH payment failed/);
    assert.equal(emails[0]?.tags?.[0], "ach-payment-failed");
    assert.equal(attioNotes.length, 0);
    assert.equal(poSessions.length, 0);

    await handleCheckoutWebhookSession(
      "checkout.session.async_payment_failed",
      checkoutSession({ payment_status: "unpaid" }),
      deps
    );
    assert.equal(emails.length, 1);
  });

  it("does not create a vendor PO for an unpaid checkout session", async () => {
    const unpaid = await createPurchaseOrderFromCheckoutSession(checkoutSession({ payment_status: "unpaid" }));
    assert.equal(unpaid, null);

    const unpaidSubscription = await createPurchaseOrderFromCheckoutSession(
      checkoutSession({ mode: "subscription", payment_status: "unpaid" })
    );
    assert.equal(unpaidSubscription, null);
  });
});

describe("Stripe webhook route ACH events", () => {
  it("handles completed, async succeeded, and async failed checkout events", () => {
    const source = readFileSync(new URL("../app/api/stripe/webhook/route.ts", import.meta.url), "utf8");
    assert.match(source, /checkout\.session\.completed/);
    assert.match(source, /checkout\.session\.async_payment_succeeded/);
    assert.match(source, /checkout\.session\.async_payment_failed/);
    assert.match(source, /handleCheckoutWebhookSession/);
  });
});
