export const ACCOUNT_SESSION_KEY = "bandit-account-session";

export type AccountSession = {
  access_token: string;
  refresh_token?: string | null;
  email?: string | null;
};

export function readAccountSession(): AccountSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(ACCOUNT_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccountSession;
    if (!parsed?.access_token) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeAccountSession(session: AccountSession): void {
  localStorage.setItem(ACCOUNT_SESSION_KEY, JSON.stringify(session));
}

export function clearAccountSession(): void {
  localStorage.removeItem(ACCOUNT_SESSION_KEY);
}

export function accountAuthHeaders(): HeadersInit {
  const token = readAccountSession()?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}
