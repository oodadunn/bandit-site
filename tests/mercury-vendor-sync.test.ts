import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { ADMIN_SESSION_COOKIE, createAdminSessionToken } from "../lib/admin-auth";
import {
  matchVendorToMercuryRecipient,
  normalizeMercuryRecipient,
  recipientHasTaxForm,
  recipientRemittanceReady,
} from "../lib/mercury-recipients";
import { resetMercuryVendorSyncForTests, syncVendorsWithMercury } from "../lib/mercury-vendor-sync";
import { getVendor, memoryPurchaseOrderVendors, resetPurchaseOrderStoreForTests } from "../lib/purchase-orders";
import { resetVendorOnboardingStoreForTests, submitVendorSetupPacket, updateVendorOnboarding } from "../lib/vendor-onboarding";
import { GET, POST } from "../app/api/admin/vendors/route";

const APPLY_PAGE = readFileSync(new URL("../app/vendors/apply/VendorApplyClient.tsx", import.meta.url), "utf8");
const ADMIN_PAGE = readFileSync(new URL("../app/admin/(portal)/vendors/VendorsAdminClient.tsx", import.meta.url), "utf8");
const SYNC_SOURCE = readFileSync(new URL("../lib/mercury-vendor-sync.ts", import.meta.url), "utf8");

const ORIGINAL_TOKEN = process.env.MERCURY_API_TOKEN;
const ORIGINAL_SECRET = process.env.ADMIN_SESSION_SECRET;
const ORIGINAL_ALLOWED = process.env.ADMIN_ALLOWED_EMAILS;
const ORIGINAL_FETCH = global.fetch;

const ACCOUNT = "987654321";
const ROUTING = "021000021";

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

function recipient(overrides: Record<string, unknown> = {}) {
  return {
    id: "rec-south",
    name: "South Wire",
    emails: ["ar@southwire.example"],
    status: "active",
    defaultPaymentMethod: "ach",
    electronicRoutingInfo: { routingNumber: ROUTING, accountNumber: ACCOUNT },
    attachments: [{ fileName: "w9.pdf", formType: "w9", uploadedAt: "2026-01-02T00:00:00Z" }],
    ...overrides,
  };
}

async function pendingVendor(overrides?: { email?: string; remit_email?: string; legal_name?: string }) {
  return submitVendorSetupPacket({
    legal_name: overrides?.legal_name ?? "South Wire LLC",
    contact_name: "Alex Vendor",
    email: overrides?.email ?? "alex@southwire.example",
    phone: "601-555-0100",
    remit_email: overrides?.remit_email ?? "ar@southwire.example",
    payment_terms: "Net 45",
    remittance_method: "ACH",
    warehouse_zips: ["30303"],
    lead_time_days: 5,
    product_lines: ["Double-Loop Ties"],
  });
}

beforeEach(() => {
  resetPurchaseOrderStoreForTests();
  resetVendorOnboardingStoreForTests();
  resetMercuryVendorSyncForTests();
  delete process.env.MERCURY_API_TOKEN;
  process.env.ADMIN_SESSION_SECRET = "mercury-sync-test-secret";
  process.env.ADMIN_ALLOWED_EMAILS = "jason@banditwire.com";
});

afterEach(() => {
  global.fetch = ORIGINAL_FETCH;
  if (ORIGINAL_TOKEN === undefined) delete process.env.MERCURY_API_TOKEN;
  else process.env.MERCURY_API_TOKEN = ORIGINAL_TOKEN;
  if (ORIGINAL_SECRET === undefined) delete process.env.ADMIN_SESSION_SECRET;
  else process.env.ADMIN_SESSION_SECRET = ORIGINAL_SECRET;
  if (ORIGINAL_ALLOWED === undefined) delete process.env.ADMIN_ALLOWED_EMAILS;
  else process.env.ADMIN_ALLOWED_EMAILS = ORIGINAL_ALLOWED;
});

describe("mercury recipient matching", () => {
  it("matches remittance email case-insensitively and reads W-9 plus ACH details", () => {
    const parsed = normalizeMercuryRecipient(recipient({ emails: ["AR@SouthWire.example"] }));
    assert.ok(parsed);
    assert.equal(recipientHasTaxForm(parsed), true);
    assert.equal(recipientRemittanceReady(parsed), true);
    const match = matchVendorToMercuryRecipient(
      { name: "Other Name", remit_email: "ar@southwire.example", email: "alex@southwire.example" },
      [parsed]
    );
    assert.equal(match?.id, "rec-south");
  });

  it("accepts taxFormType and check remittance, and ignores deleted recipients", () => {
    const check = normalizeMercuryRecipient(
      recipient({
        defaultPaymentMethod: null,
        electronicRoutingInfo: null,
        checkInfo: { address: { address1: "100 Mill Road" } },
        attachments: [{ fileName: "w8.pdf", taxFormType: "w8BEN" }],
      })
    );
    const deleted = normalizeMercuryRecipient(recipient({ id: "rec-deleted", status: "deleted" }));
    assert.ok(check);
    assert.ok(deleted);
    assert.equal(recipientHasTaxForm(check), true);
    assert.equal(recipientRemittanceReady(check), true);
    assert.equal(recipientHasTaxForm(deleted), false);
    assert.equal(recipientRemittanceReady(deleted), false);
    assert.equal(
      matchVendorToMercuryRecipient({ name: "South Wire", remit_email: "ar@southwire.example" }, [deleted]),
      null
    );
  });

  it("falls back to the contact email, then a unique normalized vendor name", () => {
    const byContact = normalizeMercuryRecipient(recipient({ id: "rec-contact", emails: ["alex@southwire.example"] }));
    const byName = normalizeMercuryRecipient(
      recipient({ id: "rec-name", name: "South Wire", emails: ["billing@other.example"] })
    );
    const duplicate = normalizeMercuryRecipient(
      recipient({ id: "rec-dup", name: "South Wire LLC", emails: ["dup@other.example"] })
    );
    assert.ok(byContact && byName && duplicate);
    assert.equal(
      matchVendorToMercuryRecipient(
        { name: "Unrelated", remit_email: "missing@southwire.example", email: "Alex@SouthWire.example" },
        [byContact]
      )?.id,
      "rec-contact"
    );
    assert.equal(
      matchVendorToMercuryRecipient(
        { name: "South Wire LLC", remit_email: "missing@southwire.example", email: "none@southwire.example" },
        [byName]
      )?.id,
      "rec-name"
    );
    assert.equal(
      matchVendorToMercuryRecipient({ name: "South Wire LLC", remit_email: null, email: null }, [byName, duplicate]),
      null
    );
  });

  it("treats a populated default payment method as remittance ready without a W-9", () => {
    const parsed = normalizeMercuryRecipient(
      recipient({
        electronicRoutingInfo: null,
        checkInfo: null,
        defaultPaymentMethod: "check",
        attachments: [],
      })
    );
    assert.ok(parsed);
    assert.equal(recipientRemittanceReady(parsed), true);
    assert.equal(recipientHasTaxForm(parsed), false);
  });
});

describe("mercury vendor sync", () => {
  it("persists newly verified W-9 and remittance flags without returning bank numbers", async () => {
    const vendor = await pendingVendor();
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    const calls: string[] = [];
    const status = await syncVendorsWithMercury({
      force: true,
      fetchImpl: async (url) => {
        calls.push(url);
        assert.match(url, /^https:\/\/api\.mercury\.com\/api\/v1\/recipients/);
        return jsonResponse({ recipients: [recipient()], page: { nextPage: null } });
      },
    });
    const saved = await getVendor(vendor.id);
    assert.equal(status.ok, true);
    assert.equal(status.message, "Synced with Mercury just now");
    assert.ok(saved?.w9_received_at);
    assert.ok(saved?.mercury_remittance_verified_at);
    assert.equal(saved?.onboarding_status, "pending");
    assert.doesNotMatch(JSON.stringify(status), new RegExp(`${ACCOUNT}|${ROUTING}`));
    assert.equal(calls.some((url) => url.includes("/recipients/attachments")), false);
  });

  it("uses the attachments endpoint when a matched recipient has no inline tax form", async () => {
    const vendor = await pendingVendor();
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    const status = await syncVendorsWithMercury({
      force: true,
      fetchImpl: async (url) => {
        if (url.includes("/recipients/attachments")) {
          return jsonResponse({
            attachments: [{ id: "att-1", recipientId: "rec-south", fileName: "w9.pdf", formType: "w9" }],
            page: { nextPage: null },
          });
        }
        return jsonResponse({
          recipients: [recipient({ attachments: [] })],
          page: { nextPage: null },
        });
      },
    });
    const saved = await getVendor(vendor.id);
    assert.equal(status.updated, 1);
    assert.ok(saved?.w9_received_at);
    assert.ok(saved?.mercury_remittance_verified_at);
  });

  it("pages through recipients and supplements omitted attachments", async () => {
    const vendor = await pendingVendor({ remit_email: "ap@later.example", email: "sales@later.example", legal_name: "Later Wire LLC" });
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    const calls: string[] = [];
    await syncVendorsWithMercury({
      force: true,
      fetchImpl: async (url) => {
        calls.push(url);
        if (url.includes("/recipients/attachments")) {
          return jsonResponse({
            attachments: [{ id: "att-2", recipientId: "rec-later", taxFormType: "w8BENE" }],
            page: { nextPage: null },
          });
        }
        if (url.includes("start_after=cursor-2")) {
          return jsonResponse({
            recipients: [
              {
                id: "rec-later",
                name: "Later Wire",
                emails: ["ap@later.example"],
                status: "active",
                defaultPaymentMethod: null,
                checkInfo: { address: { address1: "9 Dock Street" } },
              },
            ],
            page: { nextPage: null },
          });
        }
        return jsonResponse({
          recipients: [recipient({ id: "rec-other", emails: ["other@example.com"], attachments: [] })],
          page: { nextPage: "cursor-2" },
        });
      },
    });
    const saved = await getVendor(vendor.id);
    assert.ok(saved?.w9_received_at);
    assert.ok(saved?.mercury_remittance_verified_at);
    assert.ok(calls.some((url) => url.includes("start_after=cursor-2")));
    assert.ok(calls.some((url) => url.includes("/recipients/attachments")));
  });

  it("does not downgrade a manual true when Mercury has not confirmed it", async () => {
    const vendor = await pendingVendor();
    await updateVendorOnboarding(vendor.id, { w9_on_file: true, mercury_ready: true });
    const before = await getVendor(vendor.id);
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    const status = await syncVendorsWithMercury({
      force: true,
      fetchImpl: async () => jsonResponse({ recipients: [], page: { nextPage: null } }),
    });
    const saved = await getVendor(vendor.id);
    assert.equal(status.ok, true);
    assert.equal(status.message, "Synced with Mercury just now");
    assert.equal(saved?.w9_received_at, before?.w9_received_at);
    assert.equal(saved?.mercury_remittance_verified_at, before?.mercury_remittance_verified_at);
  });

  it("leaves approved vendors unchanged and keeps a manual remittance check when Mercury only has the W-9", async () => {
    const pending = await pendingVendor();
    await updateVendorOnboarding(pending.id, { mercury_ready: true });
    const approved = await pendingVendor({
      legal_name: "Approved Wire LLC",
      email: "approved@wire.example",
      remit_email: "ap@approved.example",
    });
    const row = memoryPurchaseOrderVendors().find((vendor) => vendor.id === approved.id);
    assert.ok(row);
    row.onboarding_status = "approved";
    row.approved_at = new Date().toISOString();
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    await syncVendorsWithMercury({
      force: true,
      fetchImpl: async (url) => {
        if (url.includes("/recipients/attachments")) return jsonResponse({ attachments: [], page: {} });
        return jsonResponse({
          recipients: [
            recipient({
              electronicRoutingInfo: null,
              checkInfo: null,
              defaultPaymentMethod: null,
              attachments: [{ fileName: "w9.pdf", formType: "W9" }],
            }),
            recipient({
              id: "rec-approved",
              name: "Approved Wire",
              emails: ["ap@approved.example"],
            }),
          ],
          page: { nextPage: null },
        });
      },
    });
    const savedPending = await getVendor(pending.id);
    const savedApproved = await getVendor(approved.id);
    assert.ok(savedPending?.w9_received_at);
    assert.ok(savedPending?.mercury_remittance_verified_at);
    assert.equal(savedApproved?.w9_received_at, null);
    assert.equal(savedApproved?.mercury_remittance_verified_at, null);
    assert.equal(savedApproved?.onboarding_status, "approved");
  });

  it("falls back to manual checkboxes when the Mercury token is missing", async () => {
    const vendor = await pendingVendor();
    let called = false;
    const status = await syncVendorsWithMercury({
      force: true,
      fetchImpl: async () => {
        called = true;
        return jsonResponse({ recipients: [] });
      },
    });
    const saved = await getVendor(vendor.id);
    assert.equal(called, false);
    assert.equal(status.configured, false);
    assert.equal(status.status, "not_configured");
    assert.match(status.message, /Mercury auto-sync isn't configured yet/);
    assert.equal(saved?.w9_received_at, null);
    assert.equal(saved?.mercury_remittance_verified_at, null);
  });

  it("keeps the page usable when Mercury returns an error", async () => {
    const vendor = await pendingVendor();
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    const status = await syncVendorsWithMercury({
      force: true,
      fetchImpl: async () => jsonResponse({ error: "nope" }, 500),
    });
    const saved = await getVendor(vendor.id);
    assert.equal(status.ok, false);
    assert.equal(status.status, "error");
    assert.match(status.message, /Checkboxes still work/);
    assert.equal(saved?.w9_received_at, null);
  });
});

describe("mercury sync admin route", () => {
  it("requires admin auth and reports an unconfigured token without failing the list", async () => {
    const unauthorized = await GET(new NextRequest("http://localhost/api/admin/vendors?sync=1"));
    assert.equal(unauthorized.status, 401);

    const token = createAdminSessionToken("jason@banditwire.com");
    assert.ok(token);
    const response = await GET(
      new NextRequest("http://localhost/api/admin/vendors?sync=1", {
        headers: { cookie: `${ADMIN_SESSION_COOKIE}=${token}` },
      })
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.mercury.status, "not_configured");
    assert.match(body.mercury.message, /Mercury auto-sync isn't configured yet/);
    assert.ok(Array.isArray(body.vendors));
  });

  it("syncs through the admin action and keeps Mercury off the public apply page", async () => {
    await pendingVendor();
    process.env.MERCURY_API_TOKEN = "test-mercury-token";
    global.fetch = (async () => jsonResponse({ recipients: [recipient()], page: { nextPage: null } })) as typeof fetch;
    const token = createAdminSessionToken("jason@banditwire.com");
    assert.ok(token);
    const response = await POST(
      new NextRequest("http://localhost/api/admin/vendors", {
        method: "POST",
        headers: {
          cookie: `${ADMIN_SESSION_COOKIE}=${token}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ action: "sync_mercury" }),
      })
    );
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.ok, true);
    assert.equal(body.mercury.status, "synced");
    const saved = body.vendors.find((vendor: { name: string }) => vendor.name === "South Wire LLC");
    assert.ok(saved?.w9_received_at);
    assert.ok(saved?.mercury_remittance_verified_at);
    assert.doesNotMatch(JSON.stringify(body), new RegExp(`${ACCOUNT}|${ROUTING}`));
    assert.doesNotMatch(APPLY_PAGE, /Mercury/);
    assert.match(ADMIN_PAGE, /\/api\/admin\/vendors\?sync=/);
    assert.match(ADMIN_PAGE, /Waiting on Mercury/);
    assert.match(ADMIN_PAGE, /W-9 on file \(Mercury\)/);
    assert.doesNotMatch(SYNC_SOURCE, /jason@oodaloli\.com|Hattiesburg|601-447-7987/);
  });
});
