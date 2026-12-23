import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { resetPurchaseOrderStoreForTests, getVendor, listAllVendors } from "../lib/purchase-orders";
import {
  createVendorInvite,
  resetVendorOnboardingStoreForTests,
  submitVendorSetupPacket,
  updateVendorOnboarding,
  vendorApprovalGate,
} from "../lib/vendor-onboarding";
import { vendorFacingPoNotes } from "../lib/po-pdf";
import { sendPurchaseOrderToVendor } from "../lib/po-notify";
import { createPurchaseOrder } from "../lib/purchase-orders";

const MIGRATION = readFileSync(new URL("../supabase/migrations/20261223_vendor_onboarding.sql", import.meta.url), "utf8");
const APPLY_PAGE = readFileSync(new URL("../app/vendors/apply/VendorApplyClient.tsx", import.meta.url), "utf8");
const FOOTER = readFileSync(new URL("../components/Footer.tsx", import.meta.url), "utf8");
const SEND_ROUTE = readFileSync(new URL("../app/api/admin/purchase-orders/[id]/send/route.ts", import.meta.url), "utf8");
const PO_NOTIFY = readFileSync(new URL("../lib/po-notify.ts", import.meta.url), "utf8");

beforeEach(() => {
  resetPurchaseOrderStoreForTests();
  resetVendorOnboardingStoreForTests();
});

describe("vendor onboarding migration", () => {
  it("adds onboarding columns and a private W-9 bucket additively", () => {
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS onboarding_status/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS w9_storage_path/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS mercury_remittance_verified_at/);
    assert.match(MIGRATION, /vendor-documents/);
    assert.doesNotMatch(MIGRATION, /routing_number|account_number|DROP COLUMN|DROP TABLE/i);
  });
});

describe("vendor setup packet", () => {
  it("keeps bank account collection off the public packet", () => {
    assert.match(APPLY_PAGE, /You do not need to enter bank account numbers here/);
    assert.doesNotMatch(APPLY_PAGE, /routing number/i);
    assert.match(APPLY_PAGE, /do not need to enter bank account numbers here/);
    assert.match(FOOTER, /\/vendors\/apply/);
    assert.doesNotMatch(APPLY_PAGE, /jason@oodaloli\.com|Hattiesburg/);
  });

  it("creates a pending vendor from a submitted packet and token invite", async () => {
    const invite = await createVendorInvite({ email: "sales@wireco.example", name: "Wire Co" });
    const vendor = await submitVendorSetupPacket({
      token: invite.onboarding_token,
      legal_name: "Wire Company LLC",
      dba_name: "Wire Co",
      contact_name: "Pat Seller",
      email: "sales@wireco.example",
      phone: "601-555-0199",
      remit_email: "ap@wireco.example",
      payment_terms: "Net 30",
      remittance_method: "ACH via Mercury",
      warehouse_zips: ["39401"],
      lead_time_days: 4,
      product_lines: ["Single-Loop Bale Ties"],
      w9_via_mercury: true,
    });
    assert.equal(vendor.id, invite.id);
    assert.equal(vendor.onboarding_status, "pending");
    assert.ok(vendor.onboarding_submitted_at);
    assert.equal(vendorApprovalGate(vendor).approved, false);
  });

  it("locks approval until W-9 and Mercury remittance are both verified", async () => {
    const vendor = await submitVendorSetupPacket({
      legal_name: "South Wire LLC",
      contact_name: "Alex Vendor",
      email: "alex@southwire.example",
      phone: "601-555-0100",
      remit_email: "ar@southwire.example",
      payment_terms: "Net 15",
      remittance_method: "ACH via Mercury",
      warehouse_zips: ["30303"],
      lead_time_days: 5,
      product_lines: ["Double-Loop Ties"],
      w9_via_mercury: false,
      w9_file: {
        filename: "w9.pdf",
        bytes: Buffer.from("%PDF-1.4 test"),
        contentType: "application/pdf",
      },
    });
    assert.ok(vendor.w9_received_at);
    await assert.rejects(() => updateVendorOnboarding(vendor.id, { onboarding_status: "approved" }), /Approve Vendor stays locked/);
    await updateVendorOnboarding(vendor.id, { mercury_ready: true });
    const approved = await updateVendorOnboarding(vendor.id, { onboarding_status: "approved" });
    assert.equal(approved.onboarding_status, "approved");
    assert.equal(vendorApprovalGate(approved).approved, true);
  });
});

describe("vendor PO approval gate", () => {
  it("blocks emailing a PO until the vendor is approved", async () => {
    assert.match(SEND_ROUTE, /sendPurchaseOrderToVendor/);
    assert.match(PO_NOTIFY, /vendorApprovalGateForPurchaseOrder/);
    const pending = await submitVendorSetupPacket({
      legal_name: "Pending Wire LLC",
      contact_name: "Sam Vendor",
      email: "sam@pendingwire.example",
      phone: "601-555-0111",
      remit_email: "ar@pendingwire.example",
      payment_terms: "Net 15",
      remittance_method: "ACH via Mercury",
      warehouse_zips: ["70112"],
      lead_time_days: 2,
      product_lines: ["Stand / Stump Wire"],
      w9_via_mercury: true,
    });
    const created = await createPurchaseOrder({
      vendor_id: pending.id,
      vendor_email: pending.email,
      items: [{ sku: "1414GV250", quantity: 5 }],
    });
    const blocked = await sendPurchaseOrderToVendor(created.order);
    assert.equal(blocked.ok, false);
    assert.match(blocked.error || "", /not approved|Missing W-9|Missing Mercury/i);

    const fallback = (await listAllVendors()).find((vendor) => vendor.name === "American Baling Products");
    assert.ok(fallback);
    assert.equal(vendorApprovalGate(await getVendor(fallback!.id)).approved, true);
  });
});

describe("vendor-facing PO notes", () => {
  it("strips internal draft reminder text from PDF notes", () => {
    assert.equal(vendorFacingPoNotes("Draft PO from Sales Order SO-1. Review vendor cost before sending."), null);
    assert.equal(vendorFacingPoNotes("Ship on a liftgate truck."), "Ship on a liftgate truck.");
  });
});
