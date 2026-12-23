export const VENDOR_PORTAL_SESSION_KEY = "bandit-vendor-portal-session";

export type VendorPortalSession = {
  access_token: string;
  refresh_token?: string | null;
  email?: string | null;
};

export function readVendorPortalSession(): VendorPortalSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(VENDOR_PORTAL_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VendorPortalSession;
    if (!parsed?.access_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeVendorPortalSession(session: VendorPortalSession): void {
  localStorage.setItem(VENDOR_PORTAL_SESSION_KEY, JSON.stringify(session));
}

export function clearVendorPortalSession(): void {
  localStorage.removeItem(VENDOR_PORTAL_SESSION_KEY);
}

export function vendorPortalAuthHeaders(): HeadersInit {
  const token = readVendorPortalSession()?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
