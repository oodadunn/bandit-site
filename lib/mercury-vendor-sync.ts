/**
 * Sync pending vendor W-9 and remittance flags from Mercury recipients.
 * Newly confirmed true values are persisted. Manual true values are never cleared.
 * Routing and account numbers stay in Mercury and are not stored or returned.
 */
import { listAllVendors, type VendorRecord } from "@/lib/purchase-orders";
import { updateVendorOnboarding } from "@/lib/vendor-onboarding";
import {
  matchVendorToMercuryRecipient,
  parseMercuryAttachmentsPayload,
  parseMercuryRecipientsPayload,
  recipientHasTaxForm,
  recipientRemittanceReady,
  type MercuryAttachment,
  type MercuryRecipient,
} from "@/lib/mercury-recipients";

export const MERCURY_RECIPIENTS_URL = "https://api.mercury.com/api/v1/recipients";
export const MERCURY_ATTACHMENTS_URL = "https://api.mercury.com/api/v1/recipients/attachments";

export type MercurySyncStatus = {
  configured: boolean;
  ok: boolean;
  synced_at: string | null;
  status: "synced" | "not_configured" | "error";
  message: string;
  matched: number;
  updated: number;
  waiting: number;
};

export type MercuryHttp = (
  url: string,
  init?: { method?: string; headers?: Record<string, string> }
) => Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>;

const SYNC_REUSE_MS = 3000;
const PAGE_LIMIT = 1000;
const MAX_PAGES = 20;

type SyncCache = { at: number; status: MercurySyncStatus };

const globalSync = globalThis as typeof globalThis & {
  __banditMercuryVendorSync?: { cache: SyncCache | null; inflight: Promise<MercurySyncStatus> | null };
};

function syncState() {
  if (!globalSync.__banditMercuryVendorSync) {
    globalSync.__banditMercuryVendorSync = { cache: null, inflight: null };
  }
  return globalSync.__banditMercuryVendorSync;
}

export function resetMercuryVendorSyncForTests(): void {
  globalSync.__banditMercuryVendorSync = { cache: null, inflight: null };
}

export function mercuryApiToken(): string | null {
  const token = process.env.MERCURY_API_TOKEN?.trim();
  return token || null;
}

function pendingVendors(vendors: VendorRecord[]): VendorRecord[] {
  return vendors.filter((vendor) => vendor.onboarding_status !== "approved");
}

function waitingCount(vendors: VendorRecord[]): number {
  return pendingVendors(vendors).filter((vendor) => !vendor.w9_received_at || !vendor.mercury_remittance_verified_at).length;
}

export function describeMercurySync(status: Pick<MercurySyncStatus, "configured" | "ok" | "waiting" | "matched">): string {
  if (!status.configured) return "Mercury auto-sync isn't configured yet. Check both boxes after you confirm the recipient in Mercury.";
  if (!status.ok) return "Mercury sync failed. Checkboxes still work.";
  if (status.waiting > 0 && status.matched === 0) return "Waiting on Mercury";
  return "Synced with Mercury just now";
}

function notConfiguredStatus(vendors: VendorRecord[]): MercurySyncStatus {
  const base = {
    configured: false,
    ok: true,
    synced_at: null,
    status: "not_configured" as const,
    matched: 0,
    updated: 0,
    waiting: waitingCount(vendors),
  };
  return { ...base, message: describeMercurySync(base) };
}

async function fetchPage(
  baseUrl: string,
  token: string,
  startAfter: string | null,
  fetchImpl: MercuryHttp
): Promise<unknown> {
  const url = new URL(baseUrl);
  url.searchParams.set("limit", String(PAGE_LIMIT));
  if (startAfter) url.searchParams.set("start_after", startAfter);
  const response = await fetchImpl(url.toString(), {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(`Mercury request failed (${response.status}).`);
  }
  return response.json();
}

async function fetchAllRecipients(token: string, fetchImpl: MercuryHttp): Promise<MercuryRecipient[]> {
  const recipients: MercuryRecipient[] = [];
  let startAfter: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body = await fetchPage(MERCURY_RECIPIENTS_URL, token, startAfter, fetchImpl);
    const parsed = parseMercuryRecipientsPayload(body);
    recipients.push(...parsed.recipients);
    if (parsed.nextPage) {
      startAfter = parsed.nextPage;
      continue;
    }
    if (parsed.recipients.length < PAGE_LIMIT) break;
    const lastId = parsed.recipients[parsed.recipients.length - 1]?.id ?? null;
    if (!lastId || lastId === startAfter) break;
    startAfter = lastId;
  }
  return recipients;
}

async function fetchAllAttachments(token: string, fetchImpl: MercuryHttp): Promise<MercuryAttachment[]> {
  const attachments: MercuryAttachment[] = [];
  let startAfter: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const body = await fetchPage(MERCURY_ATTACHMENTS_URL, token, startAfter, fetchImpl);
    const parsed = parseMercuryAttachmentsPayload(body);
    attachments.push(...parsed.attachments);
    if (parsed.nextPage) {
      startAfter = parsed.nextPage;
      continue;
    }
    if (parsed.attachments.length < PAGE_LIMIT) break;
    const lastId = parsed.attachments[parsed.attachments.length - 1]?.id || null;
    if (!lastId || lastId === startAfter) break;
    startAfter = lastId;
  }
  return attachments;
}

function shouldSupplementAttachments(recipients: MercuryRecipient[]): boolean {
  return recipients.some((recipient) => recipient.status === "active" && !recipient.attachmentsProvided);
}

async function runMercuryVendorSync(fetchImpl: MercuryHttp): Promise<MercurySyncStatus> {
  const vendors = await listAllVendors();
  const token = mercuryApiToken();
  if (!token) return notConfiguredStatus(vendors);

  const syncedAt = new Date().toISOString();
  try {
    const recipients = await fetchAllRecipients(token, fetchImpl);
    let attachments: MercuryAttachment[] = [];
    if (shouldSupplementAttachments(recipients)) {
      try {
        attachments = await fetchAllAttachments(token, fetchImpl);
      } catch (error) {
        console.error("mercury attachment sync failed", error instanceof Error ? error.message : "error");
      }
    } else {
      const missingTaxForm = pendingVendors(vendors).some((vendor) => {
        const match = matchVendorToMercuryRecipient(vendor, recipients);
        return match ? !recipientHasTaxForm(match) : false;
      });
      if (missingTaxForm) {
        try {
          attachments = await fetchAllAttachments(token, fetchImpl);
        } catch (error) {
          console.error("mercury attachment sync failed", error instanceof Error ? error.message : "error");
        }
      }
    }

    let matched = 0;
    let updated = 0;
    const latest = await listAllVendors();
    for (const vendor of pendingVendors(latest)) {
      const recipient = matchVendorToMercuryRecipient(vendor, recipients, attachments);
      if (!recipient) continue;
      matched += 1;
      const w9OnFile = recipientHasTaxForm(recipient, attachments);
      const remittanceReady = recipientRemittanceReady(recipient);
      const patch: { w9_on_file?: true; mercury_ready?: true } = {};
      if (w9OnFile && !vendor.w9_received_at) patch.w9_on_file = true;
      if (remittanceReady && !vendor.mercury_remittance_verified_at) patch.mercury_ready = true;
      if (!patch.w9_on_file && !patch.mercury_ready) continue;
      await updateVendorOnboarding(vendor.id, patch);
      updated += 1;
    }

    const after = await listAllVendors();
    const base = {
      configured: true,
      ok: true,
      synced_at: syncedAt,
      status: "synced" as const,
      matched,
      updated,
      waiting: waitingCount(after),
    };
    return { ...base, message: describeMercurySync(base) };
  } catch (error) {
    console.error("mercury vendor sync failed", error instanceof Error ? error.message : "error");
    const base = {
      configured: true,
      ok: false,
      synced_at: syncedAt,
      status: "error" as const,
      matched: 0,
      updated: 0,
      waiting: waitingCount(vendors),
    };
    return { ...base, message: describeMercurySync(base) };
  }
}

function mercuryFetch(url: string, init?: { method?: string; headers?: Record<string, string> }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  return fetch(url, {
    method: init?.method,
    headers: init?.headers,
    signal: controller.signal,
  }).finally(() => clearTimeout(timer));
}

export async function currentMercurySyncStatus(): Promise<MercurySyncStatus> {
  const state = syncState();
  if (state.cache) return state.cache.status;
  const vendors = await listAllVendors();
  if (!mercuryApiToken()) return notConfiguredStatus(vendors);
  const base = {
    configured: true,
    ok: true,
    synced_at: null,
    status: "synced" as const,
    matched: 0,
    updated: 0,
    waiting: waitingCount(vendors),
  };
  return { ...base, message: describeMercurySync(base) };
}

export async function syncVendorsWithMercury(options?: {
  force?: boolean;
  fetchImpl?: MercuryHttp;
}): Promise<MercurySyncStatus> {
  const state = syncState();
  const now = Date.now();
  if (!options?.force && state.cache && now - state.cache.at < SYNC_REUSE_MS) {
    return state.cache.status;
  }
  if (state.inflight && !options?.force) return state.inflight;

  const fetchImpl = options?.fetchImpl ?? mercuryFetch;
  const run = runMercuryVendorSync(fetchImpl).then((status) => {
    if (status.ok) state.cache = { at: Date.now(), status };
    return status;
  });
  state.inflight = run;
  try {
    return await run;
  } finally {
    if (state.inflight === run) state.inflight = null;
  }
}
