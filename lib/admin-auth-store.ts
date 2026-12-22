/**
 * Persistence for admin magic-link and email 2FA challenges.
 * Uses Supabase service role when configured; otherwise an in-process memory store.
 */
import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type AdminAuthPurpose = "magic_link" | "password_2fa";

export type AdminAuthChallenge = {
  id: string;
  email: string;
  purpose: AdminAuthPurpose;
  token_hash: string | null;
  code_hash: string;
  expires_at: string;
  consumed_at: string | null;
  attempt_count: number;
  created_at: string;
};

type MemoryDb = { challenges: AdminAuthChallenge[] };

const globalStore = globalThis as typeof globalThis & { __banditAdminAuth?: MemoryDb };

function memoryDb(): MemoryDb {
  if (!globalStore.__banditAdminAuth) {
    globalStore.__banditAdminAuth = { challenges: [] };
  }
  return globalStore.__banditAdminAuth;
}

export function resetAdminAuthStoreForTests(): void {
  globalStore.__banditAdminAuth = { challenges: [] };
}

export function isAdminAuthDbConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isAdminAuthDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function mapChallenge(row: Record<string, unknown>): AdminAuthChallenge {
  return {
    id: String(row.id),
    email: String(row.email),
    purpose: row.purpose as AdminAuthPurpose,
    token_hash: row.token_hash ? String(row.token_hash) : null,
    code_hash: String(row.code_hash),
    expires_at: String(row.expires_at),
    consumed_at: row.consumed_at ? String(row.consumed_at) : null,
    attempt_count: Number(row.attempt_count ?? 0),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function insertAdminAuthChallenge(
  row: Omit<AdminAuthChallenge, "id" | "created_at" | "consumed_at" | "attempt_count"> & {
    id?: string;
  }
): Promise<AdminAuthChallenge> {
  const created: AdminAuthChallenge = {
    id: row.id || randomUUID(),
    email: row.email,
    purpose: row.purpose,
    token_hash: row.token_hash,
    code_hash: row.code_hash,
    expires_at: row.expires_at,
    consumed_at: null,
    attempt_count: 0,
    created_at: new Date().toISOString(),
  };
  const client = db();
  if (!client) {
    memoryDb().challenges.unshift(created);
    return created;
  }
  const { data, error } = await client.from("admin_auth_challenges").insert(created).select("*").single();
  if (error) throw error;
  return mapChallenge(data as Record<string, unknown>);
}

export async function getAdminAuthChallenge(id: string): Promise<AdminAuthChallenge | null> {
  const client = db();
  if (!client) return memoryDb().challenges.find((row) => row.id === id) ?? null;
  const { data, error } = await client.from("admin_auth_challenges").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data ? mapChallenge(data as Record<string, unknown>) : null;
}

export async function findAdminAuthChallengeByTokenHash(tokenHash: string): Promise<AdminAuthChallenge | null> {
  const client = db();
  if (!client) {
    return memoryDb().challenges.find((row) => row.token_hash === tokenHash) ?? null;
  }
  const { data, error } = await client
    .from("admin_auth_challenges")
    .select("*")
    .eq("token_hash", tokenHash)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? mapChallenge(data as Record<string, unknown>) : null;
}

export async function latestOpenChallenge(email: string, purpose: AdminAuthPurpose): Promise<AdminAuthChallenge | null> {
  const needle = email.trim().toLowerCase();
  const now = Date.now();
  const client = db();
  if (!client) {
    return (
      memoryDb().challenges.find(
        (row) =>
          row.email === needle &&
          row.purpose === purpose &&
          !row.consumed_at &&
          Date.parse(row.expires_at) > now
      ) ?? null
    );
  }
  const { data, error } = await client
    .from("admin_auth_challenges")
    .select("*")
    .eq("email", needle)
    .eq("purpose", purpose)
    .is("consumed_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ? mapChallenge(data as Record<string, unknown>) : null;
}

export async function countRecentChallenges(email: string, sinceIso: string): Promise<number> {
  const needle = email.trim().toLowerCase();
  const client = db();
  if (!client) {
    return memoryDb().challenges.filter((row) => row.email === needle && row.created_at >= sinceIso).length;
  }
  const { count, error } = await client
    .from("admin_auth_challenges")
    .select("id", { count: "exact", head: true })
    .eq("email", needle)
    .gte("created_at", sinceIso);
  if (error) throw error;
  return count ?? 0;
}

export async function consumeOpenChallenges(email: string, purpose?: AdminAuthPurpose): Promise<void> {
  const needle = email.trim().toLowerCase();
  const consumedAt = new Date().toISOString();
  const client = db();
  if (!client) {
    for (const row of memoryDb().challenges) {
      if (row.email === needle && !row.consumed_at && (!purpose || row.purpose === purpose)) {
        row.consumed_at = consumedAt;
      }
    }
    return;
  }
  let query = client.from("admin_auth_challenges").update({ consumed_at: consumedAt }).eq("email", needle).is("consumed_at", null);
  if (purpose) query = query.eq("purpose", purpose);
  const { error } = await query;
  if (error) throw error;
}

export async function updateAdminAuthChallenge(
  id: string,
  patch: Partial<Pick<AdminAuthChallenge, "consumed_at" | "attempt_count">>
): Promise<AdminAuthChallenge> {
  const client = db();
  if (!client) {
    const existing = memoryDb().challenges.find((row) => row.id === id);
    if (!existing) throw new Error("Challenge not found.");
    Object.assign(existing, patch);
    return existing;
  }
  const { data, error } = await client.from("admin_auth_challenges").update(patch).eq("id", id).select("*").single();
  if (error) throw error;
  return mapChallenge(data as Record<string, unknown>);
}
