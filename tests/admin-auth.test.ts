import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import type { EmailPayload } from "../lib/email";
import {
  adminAllowedEmails,
  createAdminSessionToken,
  isAdminEmailAllowed,
  requestAdminMagicLink,
  requestAdminPasswordChallenge,
  verifyAdminEmailCode,
  verifyAdminMagicToken,
  verifyAdminSessionToken,
} from "../lib/admin-auth";
import { setAdminAuthSendEmailForTests } from "../lib/admin-auth-email";
import { resetAdminAuthStoreForTests } from "../lib/admin-auth-store";

let emails: EmailPayload[] = [];

beforeEach(() => {
  emails = [];
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.ADMIN_SESSION_SECRET = "admin-session-test-secret";
  process.env.ADMIN_PASSWORD = "correct-horse";
  process.env.ADMIN_ALLOWED_EMAILS = "Jason@BanditWire.com, ops@banditwire.com";
  resetAdminAuthStoreForTests();
  setAdminAuthSendEmailForTests(async (payload) => {
    emails.push(payload);
    return { ok: true, transport: "log" };
  });
});

afterEach(() => {
  setAdminAuthSendEmailForTests(null);
  resetAdminAuthStoreForTests();
});

function latestCode(): string {
  const match = emails.at(-1)?.text.match(/Verification code: (\d{6})/);
  assert.ok(match);
  return match[1];
}

function latestMagicToken(): string {
  const match = emails.at(-1)?.text.match(/token=([^&\s]+)/);
  assert.ok(match);
  return decodeURIComponent(match[1]);
}

describe("unified admin authentication", () => {
  it("defaults the allowlist and treats emails as case-insensitive", () => {
    delete process.env.ADMIN_ALLOWED_EMAILS;
    assert.deepEqual(adminAllowedEmails(), ["jason@banditwire.com"]);
    process.env.ADMIN_ALLOWED_EMAILS = "Jason@BanditWire.com";
    assert.equal(isAdminEmailAllowed("jason@banditwire.com"), true);
    assert.equal(isAdminEmailAllowed("stranger@example.com"), false);
  });

  it("does not leak whether an unapproved email exists", async () => {
    const result = await requestAdminMagicLink("stranger@example.com");
    assert.equal(result.ok, true);
    assert.match(result.message, /If that email is authorized/);
    assert.equal(emails.length, 0);
  });

  it("sends a branded magic link and accepts the 6-digit code once", async () => {
    const sent = await requestAdminMagicLink("jason@banditwire.com");
    assert.equal(sent.ok, true);
    assert.equal(emails.length, 1);
    assert.equal(emails[0].from, "Bandit Wire Admin <orders@banditwire.com>");
    assert.match(emails[0].html, /apple-icon\.png|Bandit Wire/);
    assert.doesNotMatch(emails[0].html + emails[0].text, /jason@oodaloli\.com|Hattiesburg/);
    const code = latestCode();
    const first = await verifyAdminEmailCode("jason@banditwire.com", code, "magic_link");
    assert.equal(first.ok, true);
    const second = await verifyAdminEmailCode("jason@banditwire.com", code, "magic_link");
    assert.equal(second.ok, false);
  });

  it("accepts a magic link token once", async () => {
    await requestAdminMagicLink("ops@banditwire.com");
    const token = latestMagicToken();
    const first = await verifyAdminMagicToken(token);
    assert.equal(first.ok, true);
    if (first.ok) assert.equal(first.email, "ops@banditwire.com");
    const second = await verifyAdminMagicToken(token);
    assert.equal(second.ok, false);
  });

  it("requires a password plus email code and never grants a session on password alone", async () => {
    const denied = await requestAdminPasswordChallenge("jason@banditwire.com", "wrong");
    assert.equal(denied.ok, false);
    const unknown = await requestAdminPasswordChallenge("stranger@example.com", "correct-horse");
    assert.equal(unknown.ok, false);
    if (!denied.ok && !unknown.ok) {
      assert.equal(denied.error, unknown.error);
    }
    const started = await requestAdminPasswordChallenge("jason@banditwire.com", "correct-horse");
    assert.equal(started.ok, true);
    assert.equal(emails.length, 1);
    const verified = await verifyAdminEmailCode("jason@banditwire.com", latestCode(), "password_2fa");
    assert.equal(verified.ok, true);
  });

  it("signs and verifies an allowlisted session token", () => {
    const token = createAdminSessionToken("jason@banditwire.com");
    assert.ok(token);
    const verified = verifyAdminSessionToken(token);
    assert.equal(verified.ok, true);
    assert.equal(verifyAdminSessionToken(`${token}x`).ok, false);
  });
});
