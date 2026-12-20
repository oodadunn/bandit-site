import { createHmac, timingSafeEqual } from "crypto";

export type PostponeTokenPayload = {
  subscriptionId: string;
  customerEmail: string;
  exp: number;
};

function tokenSecret(): string | null {
  const secret = process.env.SUBSCRIPTION_TOKEN_SECRET?.trim() || process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret || null;
}

function encode(payload: PostponeTokenPayload): string {
  return Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
}

function sign(body: string, secret: string): string {
  return createHmac("sha256", secret).update(body).digest("base64url");
}

export function createPostponeToken(payload: PostponeTokenPayload): string | null {
  const secret = tokenSecret();
  if (!secret) return null;
  const body = encode(payload);
  return `${body}.${sign(body, secret)}`;
}

export function verifyPostponeToken(token: string | null | undefined):
  | { ok: true; payload: PostponeTokenPayload }
  | { ok: false; error: string } {
  const secret = tokenSecret();
  if (!secret) return { ok: false, error: "Postpone signing is not configured." };
  if (!token || !token.includes(".")) return { ok: false, error: "Postpone token required." };

  const [body, signature] = token.split(".");
  if (!body || !signature) return { ok: false, error: "Invalid postpone token." };

  const expected = sign(body, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, error: "Invalid postpone token." };
  }

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as PostponeTokenPayload;
    if (!payload?.subscriptionId || !payload?.customerEmail || !payload?.exp) {
      return { ok: false, error: "Invalid postpone token." };
    }
    if (payload.exp * 1000 < Date.now()) {
      return { ok: false, error: "This postpone link has expired." };
    }
    return { ok: true, payload };
  } catch {
    return { ok: false, error: "Invalid postpone token." };
  }
}
