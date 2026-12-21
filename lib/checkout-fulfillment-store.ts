/**
 * Idempotency ledger for Stripe Checkout fulfillment.
 * Service-role only. Prevents duplicate emails, Attio notes, and BW-PO drafts
 * when Stripe retries checkout.session.completed / async payment events.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export const CHECKOUT_FULFILLMENT_STEPS = [
  "pending_payment_recorded",
  "customer_confirmation_email",
  "fulfillment_notification_email",
  "attio_order_sync",
  "purchase_order_draft",
  "async_payment_failed_notice",
] as const;

export type CheckoutFulfillmentStep = (typeof CHECKOUT_FULFILLMENT_STEPS)[number];
export type CheckoutFulfillmentStatus = "started" | "completed" | "failed";

export type CheckoutFulfillmentRecord = {
  stripe_session_id: string;
  step: CheckoutFulfillmentStep;
  status: CheckoutFulfillmentStatus;
  payment_status: string | null;
  event_type: string | null;
  created_at: string;
  updated_at: string;
};

const STALE_STARTED_MS = 5 * 60 * 1000;

type MemoryStore = {
  rows: CheckoutFulfillmentRecord[];
  forceMemory: boolean;
};

const globalStore = globalThis as typeof globalThis & { __banditCheckoutFulfillment?: MemoryStore };

function memoryStore(): MemoryStore {
  if (!globalStore.__banditCheckoutFulfillment) {
    globalStore.__banditCheckoutFulfillment = { rows: [], forceMemory: false };
  }
  return globalStore.__banditCheckoutFulfillment;
}

export function enableMemoryCheckoutFulfillmentStore(): void {
  memoryStore().forceMemory = true;
}

export function resetCheckoutFulfillmentStoreForTests(): void {
  globalStore.__banditCheckoutFulfillment = undefined;
  enableMemoryCheckoutFulfillmentStore();
}

export function isCheckoutFulfillmentDbConfigured(): boolean {
  if (memoryStore().forceMemory) return false;
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

function db(): SupabaseClient | null {
  if (!isCheckoutFulfillmentDbConfigured()) return null;
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function nowIso(): string {
  return new Date().toISOString();
}

function isMissingTableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  const message = (error.message || "").toLowerCase();
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    message.includes("checkout_fulfillment_log") ||
    message.includes("does not exist") ||
    message.includes("schema cache")
  );
}

let missingTableWarned = false;

function warnMissingTableOnce(): void {
  if (missingTableWarned) return;
  missingTableWarned = true;
  console.error(
    "checkout_fulfillment_log is unavailable; falling back to in-memory idempotency. Apply supabase/migrations/20261221_checkout_fulfillment_log.sql."
  );
}

function findMemoryRow(sessionId: string, step: CheckoutFulfillmentStep): CheckoutFulfillmentRecord | undefined {
  return memoryStore().rows.find((row) => row.stripe_session_id === sessionId && row.step === step);
}

async function readRow(
  sessionId: string,
  step: CheckoutFulfillmentStep
): Promise<CheckoutFulfillmentRecord | null> {
  const client = db();
  if (!client) return findMemoryRow(sessionId, step) ?? null;
  const { data, error } = await client
    .from("checkout_fulfillment_log")
    .select("*")
    .eq("stripe_session_id", sessionId)
    .eq("step", step)
    .maybeSingle();
  if (error) {
    if (isMissingTableError(error)) {
      warnMissingTableOnce();
      enableMemoryCheckoutFulfillmentStore();
      return findMemoryRow(sessionId, step) ?? null;
    }
    throw error;
  }
  return (data as CheckoutFulfillmentRecord | null) ?? null;
}

async function insertStarted(record: CheckoutFulfillmentRecord): Promise<"inserted" | "conflict"> {
  const client = db();
  if (!client) {
    if (findMemoryRow(record.stripe_session_id, record.step)) return "conflict";
    memoryStore().rows.push(record);
    return "inserted";
  }
  const { error } = await client.from("checkout_fulfillment_log").insert(record);
  if (!error) return "inserted";
  if (error.code === "23505") return "conflict";
  if (isMissingTableError(error)) {
    warnMissingTableOnce();
    enableMemoryCheckoutFulfillmentStore();
    return insertStarted(record);
  }
  throw error;
}

async function updateRow(
  sessionId: string,
  step: CheckoutFulfillmentStep,
  patch: Partial<CheckoutFulfillmentRecord>,
  expectedStatus?: CheckoutFulfillmentStatus
): Promise<boolean> {
  const client = db();
  const updatedAt = nowIso();
  if (!client) {
    const row = findMemoryRow(sessionId, step);
    if (!row) return false;
    if (expectedStatus && row.status !== expectedStatus) return false;
    Object.assign(row, patch, { updated_at: updatedAt });
    return true;
  }
  let query = client
    .from("checkout_fulfillment_log")
    .update({ ...patch, updated_at: updatedAt })
    .eq("stripe_session_id", sessionId)
    .eq("step", step);
  if (expectedStatus) query = query.eq("status", expectedStatus);
  const { data, error } = await query.select("stripe_session_id");
  if (error) {
    if (isMissingTableError(error)) {
      warnMissingTableOnce();
      enableMemoryCheckoutFulfillmentStore();
      return updateRow(sessionId, step, patch, expectedStatus);
    }
    throw error;
  }
  return Boolean(data?.length);
}

export class CheckoutFulfillmentInProgressError extends Error {
  constructor(sessionId: string, step: CheckoutFulfillmentStep) {
    super(`Checkout fulfillment step ${step} is already in progress for ${sessionId}.`);
    this.name = "CheckoutFulfillmentInProgressError";
  }
}

export async function claimCheckoutFulfillmentStep(input: {
  sessionId: string;
  step: CheckoutFulfillmentStep;
  paymentStatus?: string | null;
  eventType?: string | null;
}): Promise<boolean> {
  const timestamp = nowIso();
  const record: CheckoutFulfillmentRecord = {
    stripe_session_id: input.sessionId,
    step: input.step,
    status: "started",
    payment_status: input.paymentStatus ?? null,
    event_type: input.eventType ?? null,
    created_at: timestamp,
    updated_at: timestamp,
  };

  const inserted = await insertStarted(record);
  if (inserted === "inserted") return true;

  const existing = await readRow(input.sessionId, input.step);
  if (!existing) {
    const retryInsert = await insertStarted(record);
    return retryInsert === "inserted";
  }
  if (existing.status === "completed") return false;
  if (existing.status === "failed") {
    return updateRow(
      input.sessionId,
      input.step,
      {
        status: "started",
        payment_status: input.paymentStatus ?? existing.payment_status,
        event_type: input.eventType ?? existing.event_type,
      },
      "failed"
    );
  }

  const ageMs = Date.now() - new Date(existing.updated_at).getTime();
  if (Number.isFinite(ageMs) && ageMs >= STALE_STARTED_MS) {
    return updateRow(
      input.sessionId,
      input.step,
      {
        status: "started",
        payment_status: input.paymentStatus ?? existing.payment_status,
        event_type: input.eventType ?? existing.event_type,
      },
      "started"
    );
  }

  throw new CheckoutFulfillmentInProgressError(input.sessionId, input.step);
}

export async function completeCheckoutFulfillmentStep(
  sessionId: string,
  step: CheckoutFulfillmentStep
): Promise<void> {
  await updateRow(sessionId, step, { status: "completed" });
}

export async function failCheckoutFulfillmentStep(sessionId: string, step: CheckoutFulfillmentStep): Promise<void> {
  await updateRow(sessionId, step, { status: "failed" });
}

export async function getCheckoutFulfillmentStep(
  sessionId: string,
  step: CheckoutFulfillmentStep
): Promise<CheckoutFulfillmentRecord | null> {
  return readRow(sessionId, step);
}
