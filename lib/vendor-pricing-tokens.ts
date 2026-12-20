import { createHmac, timingSafeEqual } from "crypto";

export type VendorMagicPayload = {
  kind: "vendor";
  vendorId: string;
  email: string;
  exp: number;
};

export type AdminPricingPayload = {
  kind: "admin";
  submissionId?: string;
  exp: number;
};

function vendorSecret(): string | null {
  const secret = process.env.VENDOR_TOKEN_SECRET?.trim() || process.env.STRIPE_WEBHOOK_SECRET?.trim();
  return secret || null;
}

function adminSecret(): string | null {
  const secret = process.env.ADMIN_PRICING_SECRET?.trim();
  return secret || null;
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

export function createVendorMagicToken(payload: Omit<VendorMagicPayload, "kind">): string | null {
  const secret = vendorSecret();
  if (!secret) return null;
  const body = encode({ kind: "vendor", ...payload } satisfies VendorMagicPayload);
  return `${body}.${sign(body, secret)}`;
}

export function verifyVendorMagicToken(token: string | null | undefined):
  | { ok: true; payload: VendorMagicPayload }
  | { ok: false; error: string } {
  const secret = vendorSecret();
  if (!secret) return { ok: false, error: "Vendor link signing is not configured." };
  if (!token || !token.includes(".")) return { ok: false, error: "Vendor token required." };
  const [body, signature] = token.split(".");
  if (!body || !signature) return { ok: false, error: "Invalid vendor token." };
  if (!safeEqual(signature, sign(body, secret))) return { ok: false, error: "Invalid vendor token." };
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as VendorMagicPayload;
    if (payload?.kind !== "vendor" || !payload.vendorId || !payload.email || !payload.exp) {
      return { ok: false, error: "Invalid vendor token." };
    }
    if (payload.exp * 1000 < Date.now()) return { ok: false, error: "This vendor link has expired." };
    return { ok: true, payload };
  } catch {
    return { ok: false, error: "Invalid vendor token." };
  }
}

export function createAdminPricingToken(payload: Omit<AdminPricingPayload, "kind">): string | null {
  const secret = adminSecret();
  if (!secret) return null;
  const body = encode({ kind: "admin", ...payload } satisfies AdminPricingPayload);
  return `${body}.${sign(body, secret)}`;
}

export function verifyAdminPricingToken(token: string | null | undefined):
  | { ok: true; payload: AdminPricingPayload }
  | { ok: false; error: string } {
  const secret = adminSecret();
  if (!secret) return { ok: false, error: "Admin pricing is not configured." };
  if (!token) return { ok: false, error: "Admin token required." };

  if (safeEqual(token, secret)) {
    return { ok: true, payload: { kind: "admin", exp: Math.floor(Date.now() / 1000) + 60 * 60 } };
  }

  if (!token.includes(".")) return { ok: false, error: "Invalid admin token." };
  const [body, signature] = token.split(".");
  if (!body || !signature) return { ok: false, error: "Invalid admin token." };
  if (!safeEqual(signature, sign(body, secret))) return { ok: false, error: "Invalid admin token." };
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as AdminPricingPayload;
    if (payload?.kind !== "admin" || !payload.exp) return { ok: false, error: "Invalid admin token." };
    if (payload.exp * 1000 < Date.now()) return { ok: false, error: "This admin link has expired." };
    return { ok: true, payload };
  } catch {
    return { ok: false, error: "Invalid admin token." };
  }
}

export function verifyInboundSecret(provided: string | null | undefined): boolean {
  const secret = process.env.VENDOR_INBOUND_SECRET?.trim();
  if (!secret || !provided) return false;
  return safeEqual(provided, secret);
}

export function adminPricingConfigured(): boolean {
  return Boolean(adminSecret());
}

export function vendorTokenConfigured(): boolean {
  return Boolean(vendorSecret());
}
