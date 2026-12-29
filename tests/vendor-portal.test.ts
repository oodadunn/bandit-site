import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import {
  createPurchaseOrder,
  listPurchaseOrdersForVendor,
  resetPurchaseOrderStoreForTests,
  updatePurchaseOrder,
} from "../lib/purchase-orders";
import { resetVendorOnboardingStoreForTests, submitVendorSetupPacket } from "../lib/vendor-onboarding";
import { findVendorForAuthUser } from "../lib/vendor-portal-auth";
import { loadVendorPortalView, vendorFacingPaymentStatus } from "../lib/vendor-portal";

const LOGIN_PAGE = readFileSync(new URL("../app/vendor/login/VendorLoginClient.tsx", import.meta.url), "utf8");
const PORTAL_PAGE = readFileSync(new URL("../app/vendor/VendorPortalClient.tsx", import.meta.url), "utf8");
const APPLY_PAGE = readFileSync(new URL("../app/vendors/apply/VendorApplyClient.tsx", import.meta.url), "utf8");
const AUTH = readFileSync(new URL("../lib/vendor-portal-auth.ts", import.meta.url), "utf8");
const TRACKING_PAGE = readFileSync(new URL("../app/vendor-tracking/[token]/VendorTrackingClient.tsx", import.meta.url), "utf8");

beforeEach(() => {
  resetPurchaseOrderStoreForTests();
  resetVendorOnboardingStoreForTests();
});

describe("vendor portal accounts", () => {
  it("auto-creates vendor auth users with the customer checkout admin pattern", () => {
    assert.match(AUTH, /auth\.admin\.createUser/);
    assert.match(AUTH, /email_confirm: true/);
    assert.match(AUTH, /role: "vendor"/);
    assert.match(AUTH, /vendor_id/);
    assert.match(AUTH, /company_name/);
    assert.match(AUTH, /generateLink/);
    assert.match(AUTH, /type: "magiclink"/);
  });

  it("keeps apply password-free and portal sign-in magic-link only", () => {
    assert.doesNotMatch(APPLY_PAGE, /password/i);
    assert.match(LOGIN_PAGE, /Enter your email for a 1-click sign-in link to your Bandit Wire Vendor Portal/);
    assert.doesNotMatch(LOGIN_PAGE, /password/i);
    assert.doesNotMatch(LOGIN_PAGE, /Mercury|Hattiesburg|jason@oodaloli\.com/);
    assert.doesNotMatch(PORTAL_PAGE, /Mercury|Hattiesburg|jason@oodaloli\.com/);
    assert.match(PORTAL_PAGE, /Pending Approval/);
    assert.match(PORTAL_PAGE, /Approved Vendor/);
    assert.match(PORTAL_PAGE, /Download PO PDF/);
    assert.match(PORTAL_PAGE, /Add \/ Update Tracking \(Carrier, PRO\/Tracking #, BOL\)/);
    assert.match(PORTAL_PAGE, /Products & services supplied/);
    assert.doesNotMatch(PORTAL_PAGE, /Wire lines/);
    assert.match(TRACKING_PAGE, /Submit tracking/);
  });

  it("links a submitted vendor by contact email and hides draft purchase orders", async () => {
    const vendor = await submitVendorSetupPacket({
      legal_name: "Portal Wire LLC",
      contact_name: "Riley Vendor",
      email: "riley@portalwire.example",
      phone: "312-555-0144",
      remit_email: "ar@portalwire.example",
      payment_terms: "Net 45",
      remittance_method: "ACH",
      warehouse_zips: ["60601"],
      lead_time_days: 3,
      product_lines: ["Single-Loop Bale Ties"],
    });
    const matched = await findVendorForAuthUser({ email: "Riley@PortalWire.example" });
    assert.equal(matched?.id, vendor.id);

    const draft = await createPurchaseOrder({
      vendor_id: vendor.id,
      vendor_email: vendor.email,
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
    });
    assert.equal(draft.order.status, "draft");
    const sent = await createPurchaseOrder({
      vendor_id: vendor.id,
      vendor_email: vendor.email,
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 8 }],
    });
    await updatePurchaseOrder(sent.order.id, { status: "sent" });

    const visible = await listPurchaseOrdersForVendor(vendor.id);
    assert.equal(visible.length, 1);
    assert.equal(visible[0]?.status, "sent");

    const portal = await loadVendorPortalView(vendor);
    assert.equal(portal.vendor.onboarding_status, "pending");
    assert.equal(portal.purchase_orders.length, 1);
    assert.equal(portal.purchase_orders[0]?.po_number, sent.order.po_number);
    assert.equal(vendorFacingPaymentStatus("scheduled_mercury"), "Payment scheduled");
    assert.equal(vendorFacingPaymentStatus("paid"), "Paid");
  });
});
