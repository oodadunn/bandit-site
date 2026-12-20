import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createAdminPricingToken,
  createVendorMagicToken,
  verifyAdminPricingToken,
  verifyInboundSecret,
  verifyVendorMagicToken,
} from "../lib/vendor-pricing-tokens";

describe("HMAC token verification", () => {
  it("round-trips a vendor magic link and rejects tampering", () => {
    process.env.VENDOR_TOKEN_SECRET = "vendor-test-secret";
    const token = createVendorMagicToken({
      vendorId: "vendor-1",
      email: "vendor@example.com",
      exp: Math.floor(Date.now() / 1000) + 3600,
    });
    assert.ok(token);
    const ok = verifyVendorMagicToken(token);
    assert.equal(ok.ok, true);
    if (ok.ok) {
      assert.equal(ok.payload.email, "vendor@example.com");
    }
    const tampered = verifyVendorMagicToken(`${token}x`);
    assert.equal(tampered.ok, false);
  });

  it("rejects an expired vendor token", () => {
    process.env.VENDOR_TOKEN_SECRET = "vendor-test-secret";
    const token = createVendorMagicToken({
      vendorId: "vendor-1",
      email: vendorEmail(),
      exp: Math.floor(Date.now() / 1000) - 10,
    });
    const result = verifyVendorMagicToken(token);
    assert.equal(result.ok, false);
  });

  it("accepts the admin secret and a signed admin token", () => {
    process.env.ADMIN_PRICING_SECRET = "admin-test-secret";
    assert.equal(verifyAdminPricingToken("admin-test-secret").ok, true);
    const token = createAdminPricingToken({
      submissionId: "sub-1",
      exp: Math.floor(Date.now() / 1000) + 600,
    });
    const verified = verifyAdminPricingToken(token);
    assert.equal(verified.ok, true);
    if (verified.ok) assert.equal(verified.payload.submissionId, "sub-1");
    assert.equal(verifyAdminPricingToken("wrong").ok, false);
  });

  it("checks the inbound webhook secret", () => {
    process.env.VENDOR_INBOUND_SECRET = "inbound-secret";
    assert.equal(verifyInboundSecret("inbound-secret"), true);
    assert.equal(verifyInboundSecret("nope"), false);
  });
});

function vendorEmail() {
  return "vendor@example.com";
}
