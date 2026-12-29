import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { resetPurchaseOrderStoreForTests, getVendor, listAllVendors } from "../lib/purchase-orders";
import {
  createVendorInvite,
  parseProductLines,
  resetVendorOnboardingStoreForTests,
  submitVendorSetupPacket,
  updateVendorOnboarding,
  vendorApprovalGate,
} from "../lib/vendor-onboarding";
import {
  VENDOR_PRODUCT_LINES,
  isExceptionVendorPaymentTerms,
  normalizeRemittanceMethod,
  vendorRemittanceMethodLabel,
} from "../lib/vendor-onboarding-shared";
import { vendorFacingPoNotes } from "../lib/po-pdf";
import { sendPurchaseOrderToVendor } from "../lib/po-notify";
import { createPurchaseOrder } from "../lib/purchase-orders";

const MIGRATION = readFileSync(new URL("../supabase/migrations/20261223_vendor_onboarding.sql", import.meta.url), "utf8");
const POLISH_MIGRATION = readFileSync(
  new URL("../supabase/migrations/20261223_vendor_onboarding_polish.sql", import.meta.url),
  "utf8"
);
const PORTAL_MIGRATION = readFileSync(
  new URL("../supabase/migrations/20261223_vendor_portal_account.sql", import.meta.url),
  "utf8"
);
const APPLY_PAGE = readFileSync(new URL("../app/vendors/apply/VendorApplyClient.tsx", import.meta.url), "utf8");
const APPLY_SHARED = readFileSync(new URL("../lib/vendor-onboarding-shared.ts", import.meta.url), "utf8");
const APPLY_SURFACE = `${APPLY_PAGE}\n${APPLY_SHARED}`;
const APPLY_ROUTE = readFileSync(new URL("../app/api/vendors/apply/route.ts", import.meta.url), "utf8");
const ADMIN_PAGE = readFileSync(new URL("../app/admin/(portal)/vendors/VendorsAdminClient.tsx", import.meta.url), "utf8");
const EMAILS = readFileSync(new URL("../lib/vendor-onboarding-emails.ts", import.meta.url), "utf8");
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

  it("adds remittance mailing address and accepts ACH, Check, and legacy ACH via Mercury", () => {
    assert.match(POLISH_MIGRATION, /ADD COLUMN IF NOT EXISTS remit_mailing_address/);
    assert.match(POLISH_MIGRATION, /SET DEFAULT 'ACH'/);
    assert.match(POLISH_MIGRATION, /'ACH', 'Check', 'ACH via Mercury'/);
    assert.doesNotMatch(POLISH_MIGRATION, /onboarding_status\s*=/);
    assert.doesNotMatch(POLISH_MIGRATION, /routing_number|account_number|DROP COLUMN|DROP TABLE/i);
  });

  it("adds vendor portal auth_user_id additively without changing onboarding_status", () => {
    assert.match(PORTAL_MIGRATION, /ADD COLUMN IF NOT EXISTS auth_user_id UUID/);
    assert.match(PORTAL_MIGRATION, /idx_vendors_auth_user_id/);
    assert.doesNotMatch(PORTAL_MIGRATION, /onboarding_status\s*=/);
    assert.doesNotMatch(PORTAL_MIGRATION, /DROP COLUMN|DROP TABLE/i);
  });
});

describe("vendor setup packet", () => {
  it("keeps bank account collection off the public packet and hides Mercury branding", () => {
    assert.match(APPLY_SURFACE, /Once you submit this packet, our banking partner will send one secure follow-up email to your AR address/);
    assert.match(APPLY_SURFACE, /ACH \(Direct Deposit\)/);
    assert.doesNotMatch(APPLY_SURFACE, /You do not need to upload a W-9 or enter bank details on this page/);
    assert.doesNotMatch(APPLY_SURFACE, /do not need to upload|don't need to upload|do not need to enter/i);
    assert.match(APPLY_SURFACE, /ACH routing\/account info or check mailing address/);
    assert.doesNotMatch(APPLY_PAGE, /W-9 PDF|Drag and drop a W-9|Remittance mailing address|remit_street|w9_via_mercury/);
    assert.doesNotMatch(APPLY_ROUTE, /w9|remit_mailing_address|remit_street/);
    assert.doesNotMatch(APPLY_PAGE, /Mercury/);
    assert.match(APPLY_PAGE, /60601, 30303, 75201/);
    assert.doesNotMatch(APPLY_PAGE, /39401|Hattiesburg/);
    assert.match(APPLY_PAGE, /Net 45 \(Standard — default\)/);
    assert.match(APPLY_SURFACE, /Other \(requires approval\)/);
    assert.match(APPLY_PAGE, /Requested payment terms/);
    assert.match(FOOTER, /\/vendors\/apply/);
    assert.doesNotMatch(APPLY_PAGE, /jason@oodaloli\.com|Hattiesburg/);
    assert.match(APPLY_ROUTE, /"ACH"/);
    assert.match(APPLY_ROUTE, /"Net 45"/);
    assert.doesNotMatch(APPLY_PAGE, /password/i);
    assert.match(APPLY_PAGE, /Open Your Vendor Portal/);
    assert.match(APPLY_PAGE, /Products & services supplied/);
    assert.doesNotMatch(APPLY_PAGE, /Wire product lines supplied/);
    for (const line of VENDOR_PRODUCT_LINES) {
      assert.match(APPLY_SHARED, new RegExp(line.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
    assert.match(ADMIN_PAGE, /Products & services supplied/);
    assert.match(EMAILS, /Products & services supplied/);
  });

  it("keeps Mercury remittance wording on the private admin screen and flags exception terms", () => {
    assert.match(ADMIN_PAGE, /W-9 on file \(Mercury\)/);
    assert.match(ADMIN_PAGE, /Mercury remittance ready/);
    assert.match(ADMIN_PAGE, /Exception terms — approval required/);
    assert.match(ADMIN_PAGE, /Remittance mailing address/);
    assert.match(
      ADMIN_PAGE,
      /Send Mercury Invite Recipient \(with W-9 request checked\) to \{vendor\.remit_email \|\| "the AR email"\}, then check both boxes once Mercury confirms\./
    );
  });

  it("strips Mercury from vendor confirmation copy and keeps it on the internal notice", () => {
    const confirmationStart = EMAILS.indexOf("export async function confirmVendorPacketReceipt");
    const inviteStart = EMAILS.indexOf("export async function emailVendorSetupInvite");
    const reminderStart = EMAILS.indexOf("export async function remindAdminOfPendingVendors");
    const confirmation = EMAILS.slice(confirmationStart, inviteStart);
    const invite = EMAILS.slice(inviteStart, reminderStart);
    const adminNotice = EMAILS.slice(0, confirmationStart);
    assert.doesNotMatch(confirmation, /Mercury/);
    assert.doesNotMatch(invite, /Mercury/);
    assert.match(confirmation, /VENDOR_BANKING_FOLLOW_UP_NOTICE/);
    assert.match(confirmation, /Open Your Vendor Portal/);
    assert.match(invite, /VENDOR_BANKING_FOLLOW_UP_NOTICE/);
    assert.match(APPLY_SHARED, /Once you submit this packet, our banking partner will send one secure follow-up email to your AR address/);
    assert.match(adminNotice, /Exception terms — approval required/);
    assert.match(adminNotice, /Mercury/);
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
      warehouse_zips: ["60601"],
      lead_time_days: 4,
      product_lines: ["Single-Loop Bale Ties"],
    });
    assert.equal(vendor.id, invite.id);
    assert.equal(vendor.onboarding_status, "pending");
    assert.equal(vendor.remittance_method, "ACH");
    assert.equal(vendor.w9_received_at, null);
    assert.equal(vendor.w9_storage_path, null);
    assert.ok(vendor.onboarding_submitted_at);
    assert.equal(vendorApprovalGate(vendor).approved, false);
  });

  it("accepts Check packets without a mailing address and flags exception payment terms", async () => {
    const vendor = await submitVendorSetupPacket({
      legal_name: "Check Wire LLC",
      contact_name: "Casey Check",
      email: "casey@checkwire.example",
      phone: "312-555-0100",
      remit_email: "ap@checkwire.example",
      payment_terms: "Net 15",
      remittance_method: "Check",
      warehouse_zips: ["75201"],
      lead_time_days: 3,
      product_lines: ["Auto-Tie Box Wire"],
    });
    assert.equal(vendor.remittance_method, "Check");
    assert.equal(vendor.remit_mailing_address, null);
    assert.equal(isExceptionVendorPaymentTerms(vendor.payment_terms), true);
  });

  it("locks approval until W-9 and Mercury remittance are both verified", async () => {
    const vendor = await submitVendorSetupPacket({
      legal_name: "South Wire LLC",
      contact_name: "Alex Vendor",
      email: "alex@southwire.example",
      phone: "601-555-0100",
      remit_email: "ar@southwire.example",
      payment_terms: "Net 45",
      remittance_method: "ACH",
      warehouse_zips: ["30303"],
      lead_time_days: 5,
      product_lines: ["Double-Loop Ties"],
    });
    assert.equal(vendor.w9_received_at, null);
    await assert.rejects(() => updateVendorOnboarding(vendor.id, { onboarding_status: "approved" }), /Approve Vendor stays locked/);
    await updateVendorOnboarding(vendor.id, { w9_on_file: true });
    await assert.rejects(() => updateVendorOnboarding(vendor.id, { onboarding_status: "approved" }), /Approve Vendor stays locked/);
    await updateVendorOnboarding(vendor.id, { mercury_ready: true });
    const approved = await updateVendorOnboarding(vendor.id, { onboarding_status: "approved" });
    assert.equal(approved.onboarding_status, "approved");
    assert.equal(vendorApprovalGate(approved).approved, true);
  });

  it("accepts equipment sales, leasing, and service options on the existing product_lines list", async () => {
    assert.deepEqual(parseProductLines(["Baler Sales / Leasing", "not-a-real-line", "Equipment Repair & Service"]), [
      "Baler Sales / Leasing",
      "Equipment Repair & Service",
    ]);
    const vendor = await submitVendorSetupPacket({
      legal_name: "Service Wire LLC",
      contact_name: "Morgan Service",
      email: "morgan@servicewire.example",
      phone: "312-555-0188",
      remit_email: "ar@servicewire.example",
      payment_terms: "Net 45",
      remittance_method: "ACH",
      warehouse_zips: ["60601"],
      lead_time_days: 2,
      product_lines: ["Baler Sales / Leasing", "Compactor Sales / Leasing", "Equipment Repair & Service"],
    });
    assert.deepEqual(vendor.product_lines, [
      "Baler Sales / Leasing",
      "Compactor Sales / Leasing",
      "Equipment Repair & Service",
    ]);
  });
});

describe("vendor remittance helpers", () => {
  it("normalizes legacy ACH labels for vendor-facing copy", () => {
    assert.equal(normalizeRemittanceMethod("ACH via Mercury"), "ACH");
    assert.equal(vendorRemittanceMethodLabel("ACH"), "ACH (Direct Deposit)");
    assert.equal(vendorRemittanceMethodLabel("ACH via Mercury"), "ACH (Direct Deposit)");
    assert.equal(isExceptionVendorPaymentTerms("Net 45"), false);
    assert.equal(isExceptionVendorPaymentTerms("Net 30"), false);
    assert.equal(isExceptionVendorPaymentTerms("Net 15"), true);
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
      payment_terms: "Net 45",
      remittance_method: "ACH",
      warehouse_zips: ["70112"],
      lead_time_days: 2,
      product_lines: ["Stand / Stump Wire"],
    });
    const created = await createPurchaseOrder({
      vendor_id: pending.id,
      vendor_email: pending.email,
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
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
