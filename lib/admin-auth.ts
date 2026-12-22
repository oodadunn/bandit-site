import { createHmac, randomInt, randomUUID, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  consumeOpenChallenges,
  countRecentChallenges,
  findAdminAuthChallengeByTokenHash,
  getAdminAuthChallenge,
  insertAdminAuthChallenge,
  latestOpenChallenge,
  updateAdminAuthChallenge,
  type AdminAuthPurpose,
} from "@/lib/admin-auth-store";
import { sendAdminAuthEmail } from "@/lib/admin-auth-email";

export const ADMIN_SESSION_COOKIE = "bandit-admin";
export const ADMIN_SESSION_MAX_AGE_SEC = 7 * 24 * 60 * 60;
export const ADMIN_CHALLENGE_TTL_SEC = 10 * 60;
export const ADMIN_MAX_CHALLENGES_PER_WINDOW = 5;
export const ADMIN_RATE_WINDOW_MS = 15 * 60 * 1000;
export const ADMIN_MAX_CODE_ATTEMPTS = 5;

export const GENERIC_MAGIC_SENT =
  "If that email is authorized, we sent a sign-in link and a 6-digit code. Both expire in 10 minutes.";
export const GENERIC_SIGNIN_FAILED = "Unable to sign in. Check your details and try again.";
export const GENERIC_CODE_FAILED = "That code is invalid or expired. Request a new one and try again.";

type SessionPayload = {
  email: string;
  exp: number;
  iat: number;
};

type MagicPayload = {
  kind: "admin_magic";
  challengeId: string;
  email: string;
  exp: number;
};

function sessionSecret(): string | null {
  const secret =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.ADMIN_PASSWORD?.trim() ||
    process.env.TOKEN_SALT?.trim();
  return secret || null;
}

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function adminAllowedEmails(): string[] {
  const raw = process.env.ADMIN_ALLOWED_EMAILS?.trim();
  const source = raw && raw.length ? raw : "jason@banditwire.com";
  return Array.from(
    new Set(
      source
        .split(",")
        .map((value) => normalizeAdminEmail(value))
        .filter((value) => value.includes("@"))
    )
  );
}

export function isAdminEmailAllowed(email: string): boolean {
  return adminAllowedEmails().includes(normalizeAdminEmail(email));
}

function encode(payload: object): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function hashValue(value: string): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  return createHmac("sha256", secret).update(value).digest("hex");
}

export function createAdminSessionToken(email: string, now = Date.now()): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const payload: SessionPayload = {
    email: normalizeAdminEmail(email),
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + ADMIN_SESSION_MAX_AGE_SEC,
  };
  const body = encode(payload);
  return `${body}.${sign(body, secret)}`;
}

export function verifyAdminSessionToken(token: string | null | undefined): { ok: true; email: string } | { ok: false } {
  const secret = sessionSecret();
  if (!secret || !token || !token.includes(".")) return { ok: false };
  const [body, signature] = token.split(".");
  if (!body || !signature) return { ok: false };
  if (!safeEqual(signature, sign(body, secret))) return { ok: false };
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
    if (!payload?.email || !payload.exp) return { ok: false };
    if (payload.exp * 1000 < Date.now()) return { ok: false };
    if (!isAdminEmailAllowed(payload.email)) return { ok: false };
    return { ok: true, email: normalizeAdminEmail(payload.email) };
  } catch {
    return { ok: false };
  }
}

export function isAdminAuthenticated(request: NextRequest): boolean {
  const cookie = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  return verifyAdminSessionToken(cookie).ok;
}

export function applyAdminSessionCookie(response: NextResponse, email: string): NextResponse {
  const token = createAdminSessionToken(email);
  if (!token) return response;
  response.cookies.set(ADMIN_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: ADMIN_SESSION_MAX_AGE_SEC,
  });
  return response;
}

export function clearAdminSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}

function sixDigitCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

function createMagicToken(payload: MagicPayload): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const body = encode(payload);
  return `${body}.${sign(body, secret)}`;
}

function verifyMagicToken(token: string | null | undefined): { ok: true; payload: MagicPayload } | { ok: false } {
  const secret = sessionSecret();
  if (!secret || !token || !token.includes(".")) return { ok: false };
  const [body, signature] = token.split(".");
  if (!body || !signature) return { ok: false };
  if (!safeEqual(signature, sign(body, secret))) return { ok: false };
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as MagicPayload;
    if (payload?.kind !== "admin_magic" || !payload.challengeId || !payload.email || !payload.exp) return { ok: false };
    if (payload.exp * 1000 < Date.now()) return { ok: false };
    return { ok: true, payload };
  } catch {
    return { ok: false };
  }
}

async function rateLimited(email: string): Promise<boolean> {
  const since = new Date(Date.now() - ADMIN_RATE_WINDOW_MS).toISOString();
  const count = await countRecentChallenges(email, since);
  return count >= ADMIN_MAX_CHALLENGES_PER_WINDOW;
}

async function issueChallenge(email: string, purpose: AdminAuthPurpose): Promise<{ code: string; magicToken: string | null }> {
  const normalized = normalizeAdminEmail(email);
  await consumeOpenChallenges(normalized, purpose);
  const code = sixDigitCode();
  const codeHash = hashValue(`${purpose}:${normalized}:${code}`);
  if (!codeHash) throw new Error("Admin session signing is not configured.");
  const challengeId = randomUUID();
  const exp = Math.floor(Date.now() / 1000) + ADMIN_CHALLENGE_TTL_SEC;
  const magicToken =
    purpose === "magic_link"
      ? createMagicToken({ kind: "admin_magic", challengeId, email: normalized, exp })
      : null;
  const tokenHash = magicToken ? hashValue(magicToken) : null;
  await insertAdminAuthChallenge({
    id: challengeId,
    email: normalized,
    purpose,
    token_hash: tokenHash,
    code_hash: codeHash,
    expires_at: new Date(exp * 1000).toISOString(),
  });
  return { code, magicToken };
}

export async function requestAdminMagicLink(email: string): Promise<{ ok: true; message: string }> {
  const normalized = normalizeAdminEmail(email);
  if (!normalized.includes("@")) {
    return { ok: true, message: GENERIC_MAGIC_SENT };
  }
  if (!isAdminEmailAllowed(normalized)) {
    return { ok: true, message: GENERIC_MAGIC_SENT };
  }
  if (await rateLimited(normalized)) {
    return { ok: true, message: GENERIC_MAGIC_SENT };
  }
  const issued = await issueChallenge(normalized, "magic_link");
  await sendAdminAuthEmail({
    to: normalized,
    purpose: "magic_link",
    code: issued.code,
    magicToken: issued.magicToken,
  });
  return { ok: true, message: GENERIC_MAGIC_SENT };
}

export async function requestAdminPasswordChallenge(
  email: string,
  password: string
): Promise<{ ok: true; message: string } | { ok: false; error: string; status: number }> {
  const normalized = normalizeAdminEmail(email);
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected) {
    return { ok: false, error: "Admin password sign-in is not configured.", status: 503 };
  }
  const passwordOk = password.length > 0 && safeEqual(password, expected);
  if (!normalized.includes("@") || !isAdminEmailAllowed(normalized) || !passwordOk) {
    return { ok: false, error: GENERIC_SIGNIN_FAILED, status: 401 };
  }
  if (await rateLimited(normalized)) {
    return { ok: false, error: "Too many sign-in attempts. Wait a few minutes and try again.", status: 429 };
  }
  const issued = await issueChallenge(normalized, "password_2fa");
  await sendAdminAuthEmail({
    to: normalized,
    purpose: "password_2fa",
    code: issued.code,
    magicToken: null,
  });
  return { ok: true, message: "Enter the 6-digit code we emailed you. It expires in 10 minutes." };
}

async function consumeChallenge(
  challengeId: string,
  purpose: AdminAuthPurpose,
  matcher: (challenge: { email: string; code_hash: string; token_hash: string | null }) => boolean
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const challenge = await getAdminAuthChallenge(challengeId);
  if (!challenge || challenge.purpose !== purpose || challenge.consumed_at) {
    return { ok: false, error: GENERIC_CODE_FAILED };
  }
  if (Date.parse(challenge.expires_at) < Date.now()) {
    await updateAdminAuthChallenge(challenge.id, { consumed_at: new Date().toISOString() });
    return { ok: false, error: GENERIC_CODE_FAILED };
  }
  if (challenge.attempt_count >= ADMIN_MAX_CODE_ATTEMPTS) {
    await updateAdminAuthChallenge(challenge.id, { consumed_at: new Date().toISOString() });
    return { ok: false, error: GENERIC_CODE_FAILED };
  }
  if (!matcher(challenge) || !isAdminEmailAllowed(challenge.email)) {
    const attempts = challenge.attempt_count + 1;
    await updateAdminAuthChallenge(challenge.id, {
      attempt_count: attempts,
      consumed_at: attempts >= ADMIN_MAX_CODE_ATTEMPTS ? new Date().toISOString() : null,
    });
    return { ok: false, error: GENERIC_CODE_FAILED };
  }
  await updateAdminAuthChallenge(challenge.id, { consumed_at: new Date().toISOString() });
  return { ok: true, email: challenge.email };
}

export async function verifyAdminEmailCode(
  email: string,
  code: string,
  purpose: AdminAuthPurpose
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const normalized = normalizeAdminEmail(email);
  const trimmed = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(trimmed) || !isAdminEmailAllowed(normalized)) {
    return { ok: false, error: GENERIC_CODE_FAILED };
  }
  const challenge = await latestOpenChallenge(normalized, purpose);
  if (!challenge) return { ok: false, error: GENERIC_CODE_FAILED };
  const expected = hashValue(`${purpose}:${normalized}:${trimmed}`);
  return consumeChallenge(challenge.id, purpose, (row) => Boolean(expected && safeEqual(row.code_hash, expected)));
}

export async function verifyAdminMagicToken(
  token: string
): Promise<{ ok: true; email: string } | { ok: false; error: string }> {
  const verified = verifyMagicToken(token);
  if (!verified.ok) return { ok: false, error: GENERIC_CODE_FAILED };
  const tokenHash = hashValue(token);
  if (!tokenHash) return { ok: false, error: GENERIC_CODE_FAILED };
  const byHash = await findAdminAuthChallengeByTokenHash(tokenHash);
  const challenge = byHash ?? (await getAdminAuthChallenge(verified.payload.challengeId));
  if (!challenge) return { ok: false, error: GENERIC_CODE_FAILED };
  return consumeChallenge(challenge.id, "magic_link", (row) => {
    return row.email === normalizeAdminEmail(verified.payload.email) && Boolean(row.token_hash && safeEqual(row.token_hash, tokenHash));
  });
}

export function adminPasswordConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD?.trim());
}

export function adminSessionConfigured(): boolean {
  return Boolean(sessionSecret());
}
