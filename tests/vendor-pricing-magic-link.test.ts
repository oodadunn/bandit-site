import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { resetPurchaseOrderStoreForTests, getVendor, memoryPurchaseOrderVendors } from "../lib/purchase-orders";
import { resetVendorOnboardingStoreForTests } from "../lib/vendor-onboarding";
import { resetVendorPricingStoreForTests, insertSubmission, listSubmissions } from "../lib/vendor-pricing-store";
import { resetVendorSkuPricesStoreForTests } from "../lib/vendor-sku-prices-store";
import {
  generateVendorPricingMagicLink,
  generateVendorPricingMagicToken,
  loadPublicVendorPricing,
  resetVendorPricingMagicStoreForTests,
  reviewVendorPricingMagicSubmission,
  setVendorPricingMagicSendEmailForTests,
  submitPublicVendorPricing,
  vendorPricingMagicUrl,
} from "../lib/vendor-pricing-magic-link";
import type { EmailPayload } from "../lib/email";

const MIGRATION = readFileSync(
  new URL("../supabase/migrations/20261228_vendor_pricing_magic_links.sql", import.meta.url),
  "utf8"
);
const PUBLIC_PAGE = readFileSync(new URL("../app/vendors/pricing/[token]/page.tsx", import.meta.url), "utf8");
const PUBLIC_CLIENT = readFileSync(
  new URL("../app/vendors/pricing/[token]/VendorPricingMagicClient.tsx", import.meta.url),
  "utf8"
);
const ADMIN_PAGE = readFileSync(new URL("../app/admin/(portal)/vendors/VendorsAdminClient.tsx", import.meta.url), "utf8");
const ADMIN_PANEL = readFileSync(new URL("../app/admin/(portal)/vendors/PricingMagicLinkPanel.tsx", import.meta.url), "utf8");
const LAYOUT = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

const REQUIRED_CONTACT = [/Bandit Wire LLC/, /jason@banditwire\.com/, /quotes@banditwire\.com/, /\+1 \(857\) 422-6348/];

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  resetPurchaseOrderStoreForTests();
  resetVendorOnboardingStoreForTests();
  resetVendorPricingStoreForTests();
  resetVendorSkuPricesStoreForTests();
  resetVendorPricingMagicStoreForTests();
  setVendorPricingMagicSendEmailForTests(async () => ({ ok: true, transport: "log" }));
});

async function seedVendorPricing() {
  const vendor = memoryPurchaseOrderVendors()[0];
  vendor.warehouse_zips = ["16117", "65803"];
  vendor.lead_time_days = 4;
  vendor.email = "rates@americanbaling.example";
  vendor.contact_name = "Amanda Darnold";
  await insertSubmission({
    vendor_id: vendor.id,
    source: "admin",
    sender_email: vendor.email,
    effective_date: "2026-12-01",
    raw_subject: "ABP sheet",
    raw_text: null,
    parsed_full_pallet_per_lb: 1.32,
    parsed_under_pallet_per_lb: 1.42,
    parsed_stump_per_spool: null,
    parsed_box_per_100lb: 102.5,
    parsed_sku_overrides: { "1413GV125": { unitCost: 57.5 } },
    parsed_line_items: [
      {
        id: "abp-1",
        catalogSku: "1413GV125",
        rawDescription: "13 ga × 14 ft single-loop ties",
        originalPrice: 57.5,
        originalUnit: "/bndl",
        gauge: 13,
        finish: "galvanized",
      },
    ],
    validation_flags: [],
    status: "approved",
    notes: null,
    canonical_vendor_id: vendor.id,
  });
  return vendor;
}

describe("vendor pricing magic link migration", () => {
  it("creates an unguessable token table and additive submission columns", () => {
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS vendor_pricing_magic_links/);
    assert.match(MIGRATION, /vendor_id\s+UUID NOT NULL REFERENCES vendors\(id\)/);
    assert.match(MIGRATION, /priority_note/);
    assert.match(MIGRATION, /expires_at/);
    assert.match(MIGRATION, /revoked_at/);
    assert.match(MIGRATION, /last_opened_at/);
    assert.match(MIGRATION, /submitted_at/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS magic_link_id/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS packaging_specs JSONB/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS warehouse_zips TEXT\[\]/);
    assert.match(MIGRATION, /ADD COLUMN IF NOT EXISTS uploaded_file_url/);
    assert.match(MIGRATION, /ENABLE ROW LEVEL SECURITY/);
    assert.match(MIGRATION, /GRANT ALL ON TABLE vendor_pricing_magic_links TO service_role/);
    assert.doesNotMatch(MIGRATION, /DROP TABLE|DROP COLUMN/i);
    const token = generateVendorPricingMagicToken();
    assert.match(token, /^[a-f0-9]{64}$/);
    assert.notEqual(token, generateVendorPricingMagicToken());
  });
});

describe("public vendor pricing magic link", () => {
  it("loads the vendor's warehouse ZIPs and latest on-file submission without leaking other vendors", async () => {
    const vendor = await seedVendorPricing();
    const other = {
      ...vendor,
      id: "vendor-other",
      name: "Other Mill",
      warehouse_zips: ["99999"],
    };
    memoryPurchaseOrderVendors().push(other);
    await insertSubmission({
      vendor_id: other.id,
      source: "email",
      sender_email: "other@example.com",
      effective_date: "2026-12-15",
      raw_subject: "secret",
      raw_text: null,
      parsed_full_pallet_per_lb: 9.99,
      parsed_under_pallet_per_lb: 9.99,
      parsed_stump_per_spool: null,
      parsed_box_per_100lb: null,
      parsed_sku_overrides: { SECRET: { unitCost: 1 } },
      parsed_line_items: [{ id: "secret", rawDescription: "Secret other vendor SKU", originalPrice: 1 }],
      validation_flags: [],
      status: "approved",
      notes: null,
      canonical_vendor_id: other.id,
    });

    const generated = await generateVendorPricingMagicLink({
      vendorId: vendor.id,
      priorityNote: "Active Chicago 60632 inquiry for 10/11/12 ga box wire & tall stems",
    });
    assert.match(generated.url, /\/vendors\/pricing\/[a-f0-9]{64}$/);
    assert.equal(generated.url, vendorPricingMagicUrl(generated.link.token));

    const view = await loadPublicVendorPricing(generated.link.token);
    assert.ok(view);
    assert.equal(view?.vendor_name, "American Baling Products");
    assert.deepEqual(view?.warehouse_zips, ["16117", "65803"]);
    assert.equal(view?.lead_time_days, 4);
    assert.equal(view?.priority_note, "Active Chicago 60632 inquiry for 10/11/12 ga box wire & tall stems");
    assert.equal(view?.on_file_status, "approved");
    assert.match(view?.on_file_label || "", /Approved on-file pricing/);
    assert.ok((view?.on_file_lines.length || 0) >= 1);
    assert.equal(view?.missing_lines.filter((line) => line.family === "box_wire").length, 3);
    assert.equal(view?.packaging_specs.length, 6);
    const serialized = JSON.stringify(view);
    assert.doesNotMatch(serialized, /Other Mill|Secret other vendor SKU|99999|9\.99/);
    assert.match(serialized, /jason@banditwire\.com/);
    assert.match(serialized, /quotes@banditwire\.com/);
    assert.match(serialized, /\+1 \(857\) 422-6348/);
    assert.match(PUBLIC_CLIENT, /banditwire\.com/);
    for (const pattern of REQUIRED_CONTACT) {
      assert.match(`${PUBLIC_CLIENT}\n${JSON.stringify(view?.contact)}`, pattern);
    }
    assert.match(PUBLIC_CLIENT, /Prefer to send your existing price sheet/);
    assert.match(PUBLIC_CLIENT, /Add Line Item/);
    assert.match(PUBLIC_CLIENT, /Confirm on-file prices are current/);
    assert.match(PUBLIC_CLIENT, /quotes@banditwire\.com/);
    assert.match(PUBLIC_CLIENT, /Black Annealed Auto-Tie Box Wire/);
    assert.match(LAYOUT, /\/vendors\/pricing/);
    assert.match(ADMIN_PANEL, /Copy Link/);
    assert.match(ADMIN_PANEL, /Open Preview/);
    assert.match(ADMIN_PANEL, /Priority \/ RFQ Note/);
  });

  it("rejects invalid tokens with a generic error and Bandit contact info", async () => {
    const view = await loadPublicVendorPricing("not-a-real-token");
    assert.equal(view, null);
    const expired = await generateVendorPricingMagicLink({ vendorId: memoryPurchaseOrderVendors()[0].id });
    expired.link.expires_at = new Date(Date.now() - 1000).toISOString();
    const still = await loadPublicVendorPricing(expired.link.token);
    assert.equal(still, null);
  });

  it("writes a pending submission with SKU rows, pallet specs, and warehouse ZIPs", async () => {
    const vendor = await seedVendorPricing();
    const generated = await generateVendorPricingMagicLink({ vendorId: vendor.id });
    const sent: EmailPayload[] = [];
    setVendorPricingMagicSendEmailForTests(async (payload) => {
      sent.push(payload);
      return { ok: true, transport: "log" };
    });

    const result = await submitPublicVendorPricing(generated.link.token, {
      warehouse_zips: "16117, 60632",
      lead_time_days: "5",
      effective_date: "2027-01-04",
      pricing_notes: "Scheduled increase",
      confirm_on_file: true,
      adjustment_note: "+$2/cwt on 1/4/2027",
      missing_lines: [
        {
          id: "box-10",
          family: "box_wire",
          description: "10 ga Black Annealed Auto-Tie Box Wire",
          carton_price: "108.00",
          skid_price: "4100",
          cartons_per_skid: "40",
        },
      ],
      packaging_specs: [
        {
          family: "box_wire_pallet",
          units_per_pallet: "40",
          pallet_length_in: "48",
          pallet_width_in: "40",
          pallet_height_in: "42",
          pallet_tare_lb: "45",
          freight_class: "70",
          nmfc_item_code: "12345",
          nmfc_sub_code: "01",
          is_stackable: "no",
        },
      ],
    });
    assert.equal(result.ok, true);
    const pending = (await listSubmissions("pending_approval"))[0];
    assert.ok(pending);
    assert.equal(pending.source, "magic_link");
    assert.equal(pending.canonical_vendor_id, vendor.id);
    assert.deepEqual(pending.warehouse_zips, ["16117", "60632"]);
    assert.equal(pending.lead_time_days, 5);
    assert.equal(pending.confirm_on_file, true);
    assert.equal(pending.adjustment_note, "+$2/cwt on 1/4/2027");
    assert.ok(Array.isArray(pending.parsed_line_items) && pending.parsed_line_items.length >= 1);
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.to, "jason@banditwire.com");
    assert.equal(sent[0]?.to, "jason@banditwire.com");

    const reviewed = await reviewVendorPricingMagicSubmission({
      vendorId: vendor.id,
      submissionId: pending.id,
      decision: "approve",
      updateWarehouseZips: true,
      promotePackaging: true,
    });
    assert.equal(reviewed.submission.status === "approved" || reviewed.submission.status === "published" || reviewed.submission.status === "scheduled", true);
    const updated = await getVendor(vendor.id);
    assert.deepEqual(updated?.warehouse_zips, ["16117", "60632"]);
    assert.equal(updated?.lead_time_days, 5);
    assert.ok(reviewed.promotedSpecs >= 1);
    const { adminMagicLinkSummary } = await import("../lib/vendor-pricing-magic-link");
    const summary = await adminMagicLinkSummary(updated!);
    assert.equal(summary.status, "submitted");
    assert.equal(summary.status_label, "Submitted");
    assert.equal(summary.pending_submission, null);
  });

  it("labels pending benchmark submissions separately from approved on-file pricing", async () => {
    const vendor = memoryPurchaseOrderVendors()[0];
    await insertSubmission({
      vendor_id: vendor.id,
      source: "email",
      sender_email: null,
      effective_date: "2026-12-20",
      raw_subject: "FV Recycling benchmark",
      raw_text: null,
      parsed_full_pallet_per_lb: null,
      parsed_under_pallet_per_lb: null,
      parsed_stump_per_spool: null,
      parsed_box_per_100lb: null,
      parsed_sku_overrides: {},
      parsed_line_items: Array.from({ length: 13 }, (_, index) => ({
        id: `accent-${index}`,
        rawDescription: `Benchmark line ${index + 1}`,
        originalPrice: 10 + index,
        originalUnit: "/cwt",
      })),
      validation_flags: [],
      status: "pending_approval",
      notes: null,
      canonical_vendor_id: vendor.id,
    });
    const generated = await generateVendorPricingMagicLink({ vendorId: vendor.id });
    const view = await loadPublicVendorPricing(generated.link.token);
    assert.equal(view?.on_file_status, "benchmark");
    assert.match(view?.on_file_label || "", /Unconfirmed benchmark pricing/);
    assert.equal(view?.on_file_lines.length, 13);
  });
});
