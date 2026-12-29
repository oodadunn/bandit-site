import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { ADMIN_NAV_GROUPS } from "../lib/admin-nav";
import {
  countActionableOrders,
  countActionablePurchaseOrders,
  countPendingVendors,
  getAdminNavCounts,
} from "../lib/admin-nav-counts";
import {
  resetOrderOpsStoreForTests,
  setOpsOrderArchived,
  updateOpsOrder,
  upsertOpsFromQuote,
} from "../lib/order-to-cash";
import {
  createPurchaseOrder,
  resetPurchaseOrderStoreForTests,
  updatePurchaseOrder,
} from "../lib/purchase-orders";
import { createVendorInvite, resetVendorOnboardingStoreForTests } from "../lib/vendor-onboarding";

const SIDEBAR = readFileSync(new URL("../components/admin/AdminSidebar.tsx", import.meta.url), "utf8");
const PORTAL_LAYOUT = readFileSync(new URL("../app/admin/(portal)/layout.tsx", import.meta.url), "utf8");

beforeEach(() => {
  resetOrderOpsStoreForTests();
  resetPurchaseOrderStoreForTests();
  resetVendorOnboardingStoreForTests();
});

async function seedOrder(id: string) {
  return upsertOpsFromQuote({
    orderId: id,
    customer_name: "Alex Rivera",
    company: "Rivera Recycling",
    email: "alex@rivera.example",
    delivery_address: "100 Mill Rd",
    delivery_city: "Tulsa",
    delivery_state: "OK",
    delivery_zip: "74103",
    items: [
      {
        product_id: "BW-SL-14GV-14F-250",
        product_name: "Single-loop bale ties",
        gauge: "14",
        length_ft: 14,
        package_label: "250 ties / bundle",
        quantity: 10,
      },
    ],
  });
}

describe("admin ERP navigation", () => {
  it("groups sidebar items in the ERP-first order", () => {
    assert.deepEqual(
      ADMIN_NAV_GROUPS.map((group) => ({
        label: group.label,
        items: group.items.map((item) => item.label),
      })),
      [
        { label: "Overview", items: ["Dashboard"] },
        { label: "Order-to-Cash", items: ["Orders", "Purchase Orders", "Vendors", "RFQs", "Pricing"] },
        { label: "Sales & Customers", items: ["Accounts", "Leads", "Calls", "Site Surveys"] },
        {
          label: "Marketing & Growth",
          items: ["Partner Network", "Traffic & Analytics", "Blog & Images", "GTM Roadmap"],
        },
      ]
    );
  });

  it("keeps existing routes and puts action badges only on Order-to-Cash work queues", () => {
    const items = ADMIN_NAV_GROUPS.flatMap((group) => group.items);
    assert.equal(items.find((item) => item.label === "Dashboard")?.href, "/admin/dashboard?tab=overview");
    assert.equal(items.find((item) => item.label === "Orders")?.href, "/admin/orders");
    assert.equal(items.find((item) => item.label === "Purchase Orders")?.href, "/admin/purchase-orders");
    assert.equal(items.find((item) => item.label === "Vendors")?.href, "/admin/vendors");
    assert.equal(items.find((item) => item.label === "RFQs")?.href, "/admin/rfqs");
    assert.equal(items.find((item) => item.label === "Pricing")?.href, "/admin/pricing");
    assert.equal(items.find((item) => item.label === "Accounts")?.href, "/admin/dashboard?tab=accounts");
    assert.equal(items.find((item) => item.label === "Blog & Images")?.href, "/admin/blog");
    assert.equal(items.find((item) => item.label === "GTM Roadmap")?.href, "/admin/roadmap");
    assert.deepEqual(
      items.filter((item) => item.badge).map((item) => [item.label, item.badge]),
      [
        ["Orders", "orders"],
        ["Purchase Orders", "purchaseOrders"],
        ["Vendors", "vendors"],
      ]
    );
  });

  it("renders the shared nav config from the single sidebar used on desktop and mobile", () => {
    assert.match(SIDEBAR, /ADMIN_NAV_GROUPS/);
    assert.match(SIDEBAR, /\/api\/admin\/nav-counts/);
    assert.match(SIDEBAR, /lg:hidden/);
    assert.match(PORTAL_LAYOUT, /AdminSidebar/);
    assert.doesNotMatch(SIDEBAR, /label: "Operations"/);
    assert.doesNotMatch(SIDEBAR, /label: "Growth"/);
    assert.doesNotMatch(SIDEBAR, /label: "Content"/);
    assert.doesNotMatch(SIDEBAR, /label: "Planning"/);
  });
});

describe("admin nav action counts", () => {
  it("counts active pre-fulfillment orders and ignores shipped, delivered, canceled, and archived rows", () => {
    assert.equal(
      countActionableOrders([
        { ops_status: "quote_requested", archived_at: null, status: "quote_requested" },
        { ops_status: "vendor_freight_requested", archived_at: null, status: null },
        { ops_status: "vendor_quoted", archived_at: null, status: null },
        { ops_status: "customer_quoted", archived_at: null, status: null },
        { ops_status: "sales_order_signed", archived_at: null, status: null },
        { ops_status: "po_issued", archived_at: null, status: null },
        { ops_status: "paid", archived_at: null, status: null },
        { ops_status: "in_transit", archived_at: null, status: null },
        { ops_status: "delivered", archived_at: null, status: null },
        { ops_status: "vendor_paid", archived_at: null, status: null },
        { ops_status: "quote_requested", archived_at: "2026-12-23T00:00:00.000Z", status: null },
        { ops_status: "paid", archived_at: null, status: "canceled" },
      ]),
      7
    );
  });

  it("counts draft and unpaid purchase orders, excluding paid and void", () => {
    assert.equal(
      countActionablePurchaseOrders([
        { status: "draft" },
        { status: "sent" },
        { status: "scheduled_mercury" },
        { status: "paid" },
        { status: "void" },
      ]),
      3
    );
  });

  it("counts vendors still waiting on onboarding approval", () => {
    assert.equal(
      countPendingVendors([
        { onboarding_status: "pending" },
        { onboarding_status: "pending" },
        { onboarding_status: "approved" },
        { onboarding_status: "rejected" },
      ]),
      2
    );
  });

  it("loads live counts from the in-memory admin stores", async () => {
    const open = await seedOrder("11111111-1111-1111-1111-111111111111");
    const shipped = await seedOrder("22222222-2222-2222-2222-222222222222");
    await updateOpsOrder(shipped.id, { ops_status: "in_transit" });
    const archived = await seedOrder("33333333-3333-3333-3333-333333333333");
    await setOpsOrderArchived(archived.id, true);
    assert.equal(open.ops_status, "quote_requested");

    const draft = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 10 }],
      ship_to: { city: "Tulsa", state: "OK", postal_code: "74103" },
    });
    const paid = await createPurchaseOrder({
      items: [{ sku: "BW-SL-14GV-14F-250", quantity: 5 }],
      ship_to: { city: "Tulsa", state: "OK", postal_code: "74103" },
    });
    await updatePurchaseOrder(paid.order.id, { status: "paid", paid_at: new Date().toISOString() });
    assert.equal(draft.order.status, "draft");

    await createVendorInvite({ email: "pending@vendor.example", name: "Pending Mill" });

    const counts = await getAdminNavCounts();
    assert.deepEqual(counts, { orders: 1, purchaseOrders: 1, vendors: 1 });
  });
});
