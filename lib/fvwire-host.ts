/**
 * fvwire.com white-label host isolation.
 * Public RFQ pages on this host must never leak Bandit Wire branding.
 */

export const FV_WIRE_HOSTS = ["fvwire.com", "www.fvwire.com"] as const;
export const FV_WIRE_PRIVATE_PATH = "/fvwire-private";

export const FV_WIRE_BRAND = {
  name: "FV Wire",
  domain: "fvwire.com",
  siteUrl: "https://fvwire.com",
  logoSrc: "/images/fvwire-logo.jpg",
} as const;

export function normalizeHost(value: string | null | undefined): string {
  return (value || "").split(",")[0]?.trim().split(":")[0]?.toLowerCase() || "";
}

export function isFvWireHost(value: string | null | undefined): boolean {
  const host = normalizeHost(value);
  return host === "fvwire.com" || host === "www.fvwire.com";
}

export function requestHostFromHeaders(headers: { get(name: string): string | null }): string {
  return normalizeHost(headers.get("x-bandit-host") || headers.get("x-forwarded-host") || headers.get("host"));
}

export function isFvWireAllowedPath(pathname: string): boolean {
  const path = pathname.split("?")[0] || "/";
  if (path === FV_WIRE_PRIVATE_PATH) return true;
  if (path === "/favicon.ico") return true;
  if (path === FV_WIRE_BRAND.logoSrc) return true;
  if (path.startsWith("/_next/")) return true;
  if (/^\/rfq\/[A-Za-z0-9]+\/?$/.test(path)) return true;
  if (/^\/vendors\/rfq\/[A-Za-z0-9]+\/?$/.test(path)) return true;
  if (path === "/api/rfq" || path.startsWith("/api/rfq/")) return true;
  return false;
}

export function rfqTokenFromPath(pathname: string): { kind: "buyer" | "vendor"; token: string } | null {
  const path = pathname.split("?")[0] || "";
  const buyer = /^\/rfq\/([A-Za-z0-9]+)\/?$/.exec(path);
  if (buyer?.[1]) return { kind: "buyer", token: buyer[1] };
  const vendor = /^\/vendors\/rfq\/([A-Za-z0-9]+)\/?$/.exec(path);
  if (vendor?.[1]) return { kind: "vendor", token: vendor[1] };
  return null;
}

export function publicRfqBaseUrl(brand: "fvwire" | "bandit", fallbackOrigin?: string): string {
  if (brand === "fvwire") return FV_WIRE_BRAND.siteUrl;
  if (fallbackOrigin) return fallbackOrigin.replace(/\/$/, "");
  return "https://www.banditwire.com";
}

export function buyerMagicLink(brand: "fvwire" | "bandit", token: string, fallbackOrigin?: string): string {
  return `${publicRfqBaseUrl(brand, fallbackOrigin)}/rfq/${encodeURIComponent(token)}`;
}

export function vendorMagicLink(brand: "fvwire" | "bandit", token: string, fallbackOrigin?: string): string {
  return `${publicRfqBaseUrl(brand, fallbackOrigin)}/vendors/rfq/${encodeURIComponent(token)}`;
}
