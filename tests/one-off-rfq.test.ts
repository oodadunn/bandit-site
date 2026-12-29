import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { beforeEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import { GET as getVendorRfq } from "../app/api/rfq/vendor/[token]/route";
import {
  createAdminRfq,
  generateRfqToken,
  inviteVendorsToRfq,
  loadPublicBuyerRfq,
  loadPublicVendorRfq,
  resetOneOffRfqStoreForTests,
  savePublicBuyerRfq,
  submitPublicVendorRfq,
} from "../lib/one-off-rfq";
import { memoryPurchaseOrderVendors, resetPurchaseOrderStoreForTests } from "../lib/purchase-orders";

const MIGRATION = readFileSync(new URL("../supabase/migrations/20261229_one_off_rfqs.sql", import.meta.url), "utf8");
const BUYER_CLIENT = readFileSync(new URL("../app/rfq/[token]/BuyerRfqClient.tsx", import.meta.url), "utf8");
const VENDOR_CLIENT = readFileSync(new URL("../app/vendors/rfq/[token]/VendorOneOffRfqClient.tsx", import.meta.url), "utf8");
const ADMIN_NAV = readFileSync(new URL("../lib/admin-nav.ts", import.meta.url), "utf8");

const BUYER_SECRETS = [/Don Gaines/i, /Mid America Paper Recycling/i, /dgaines@midamericapaper\.com/i, /Hattiesburg/i, /39401/, /39402/, /Woodland Hills/i, /jason@oodaloli\.com/i, /601-447-7987/];

beforeEach(() => {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  resetPurchaseOrderStoreForTests();
  resetOneOffRfqStoreForTests();
});

describe("one-off RFQ migration", () => {
  it("creates service-role RFQ tables with RLS and 48-char tokens", () => {
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS rfq_requests/);
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS rfq_line_items/);
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS rfq_vendor_invites/);
    assert.match(MIGRATION, /CREATE TABLE IF NOT EXISTS rfq_vendor_line_quotes/);
    assert.match(MIGRATION, /ENABLE ROW LEVEL SECURITY/);
    assert.match(MIGRATION, /REVOKE ALL ON TABLE rfq_requests FROM PUBLIC, anon, authenticated/);
    assert.match(MIGRATION, /GRANT ALL ON TABLE rfq_requests TO service_role/);
    assert.match(MIGRATION, /brand\s+TEXT NOT NULL DEFAULT 'fvwire'/);
    assert.equal(generateRfqToken().length, 48);
    assert.match(ADMIN_NAV, /\/admin\/rfqs/);
    assert.match(BUYER_CLIENT, /Submit Quote Request/);
    assert.match(BUYER_CLIENT, /Quotes are valid for 10 days/);
    assert.match(VENDOR_CLIENT, /Submit 10-Day Quote/);
    assert.doesNotMatch(VENDOR_CLIENT, /buyer_name|buyer_company|buyer_email/);
  });
});

describe("blinded vendor RFQ API", () => {
  it("never returns buyer identity on the vendor magic-link payload", async () => {
    const created = await createAdminRfq({
      brand: "fvwire",
      buyer_name: "Don Gaines",
      buyer_company: "Mid America Paper Recycling",
      buyer_email: "dgaines@midamericapaper.com",
      lines: [
        {
          wire_type: "Auto-Tie Box Wire",
          gauge: "11 GA",
          finish: "Black Annealed",
          size_spec: "100 lb Cartons (36/skid)",
          unit: "Cartons",
          qty: 24,
          dest_zip: "60632",
          dest_city: "Chicago, IL",
          cadence: "Monthly",
        },
      ],
    });
    const buyer = await savePublicBuyerRfq(created.rfq.buyer_token, {
      buyer_name: "Don Gaines",
      buyer_company: "Mid America Paper Recycling",
      buyer_email: "dgaines@midamericapaper.com",
      submit: true,
      lines: [
        {
          id: created.lines[0]?.id,
          wire_type: "Auto-Tie Box Wire",
          gauge: "11 GA",
          finish: "Black Annealed",
          size_spec: "100 lb Cartons (36/skid)",
          unit: "Cartons",
          qty: 24,
          dest_zip: "60632",
          dest_city: "Chicago, IL",
          cadence: "Monthly",
        },
      ],
    });
    assert.equal(buyer.ok, true);

    const vendor = memoryPurchaseOrderVendors()[0];
    const invited = await inviteVendorsToRfq(created.rfq.id, [vendor.id]);
    const token = invited.vendors[0]?.invite.vendor_token;
    assert.ok(token);
    assert.equal(token?.length, 48);

    const view = await loadPublicVendorRfq(token!);
    assert.ok(view);
    assert.equal(view?.rfq_number, created.rfq.rfq_number);
    assert.equal(view?.lines[0]?.ship_to.includes("60632"), true);
    const serialized = JSON.stringify(view);
    for (const pattern of BUYER_SECRETS) {
      assert.doesNotMatch(serialized, pattern);
    }
    assert.equal("buyer_name" in (view as object), false);
    assert.equal("buyer_company" in (view as object), false);
    assert.equal("buyer_email" in (view as object), false);

    const response = await getVendorRfq(new NextRequest(`http://localhost/api/rfq/vendor/${token}`), {
      params: Promise.resolve({ token: token! }),
    });
    const json = await response.json();
    const apiSerialized = JSON.stringify(json);
    for (const pattern of BUYER_SECRETS) {
      assert.doesNotMatch(apiSerialized, pattern);
    }
    assert.equal(json.ok, true);
    assert.equal(json.rfq.rfq_number, created.rfq.rfq_number);

    const submitted = await submitPublicVendorRfq(token!, {
      lines: [
        {
          id: view!.lines[0].id,
          unit_price: "104.50",
          ship_from_zip: "65803",
          freight_usd: "310",
          lead_time: "2-3 days",
        },
      ],
    });
    assert.equal(submitted.ok, true);
    const buyerView = await loadPublicBuyerRfq(created.rfq.buyer_token);
    assert.equal(buyerView?.editable, false);
  });
});
