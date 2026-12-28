import { randomUUID } from "crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { parseDestinationAccessorials, priority1AccessorialsForDelivery, type DestinationAccessorials } from "@/lib/freight/accessorials";
import { buildCartHandlingUnits, type FreightCartLine } from "@/lib/freight/packaging";
import { loadWirePackagingSpecs } from "@/lib/freight/packaging-specs";
import {
  isPriority1Configured,
  priority1DisabledResult,
  rateAcrossWarehouseZips,
  type MultiOriginRateSuccess,
  type Priority1ClientOptions,
  type Priority1DisabledResult,
} from "@/lib/freight/priority1";
import { listVendors, type VendorRecord } from "@/lib/purchase-orders";

export type Priority1FreightQuoteRecord = {
  id: string;
  order_id: string | null;
  vendor_id: string | null;
  origin_zip: string | null;
  destination_zip: string | null;
  request_payload: unknown;
  response_payload: unknown;
  lowest_rate_cents: number | null;
  selected_carrier: string | null;
  transit_days: number | null;
  quote_id: string | null;
  error_message: string | null;
  created_at: string;
};

export type ShadowQuoteOrderInput = {
  orderId: string;
  destinationZip: string;
  destinationCity?: string | null;
  destinationState?: string | null;
  receivingAccess?: "commercial_dock" | "liftgate" | null;
  accessorials?: DestinationAccessorials | null;
  items: FreightCartLine[];
  vendorId?: string | null;
};

type MemoryStore = {
  quotes: Priority1FreightQuoteRecord[];
  forceMemory: boolean;
};

const globalStore = globalThis as typeof globalThis & { __banditPriority1Quotes?: MemoryStore };

function memoryDb(): MemoryStore {
  if (!globalStore.__banditPriority1Quotes) {
    globalStore.__banditPriority1Quotes = { quotes: [], forceMemory: false };
  }
  return globalStore.__banditPriority1Quotes;
}

export function enableMemoryPriority1QuoteStore(): void {
  memoryDb().forceMemory = true;
}

export function resetPriority1QuoteStoreForTests(): void {
  globalStore.__banditPriority1Quotes = undefined;
  enableMemoryPriority1QuoteStore();
}

function db(): SupabaseClient | null {
  if (memoryDb().forceMemory) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

function mapQuote(row: Record<string, unknown>): Priority1FreightQuoteRecord {
  return {
    id: String(row.id ?? randomUUID()),
    order_id: row.order_id == null ? null : String(row.order_id),
    vendor_id: row.vendor_id == null ? null : String(row.vendor_id),
    origin_zip: row.origin_zip == null ? null : String(row.origin_zip),
    destination_zip: row.destination_zip == null ? null : String(row.destination_zip),
    request_payload: row.request_payload ?? null,
    response_payload: row.response_payload ?? null,
    lowest_rate_cents: row.lowest_rate_cents == null ? null : Number(row.lowest_rate_cents),
    selected_carrier: row.selected_carrier == null ? null : String(row.selected_carrier),
    transit_days: row.transit_days == null ? null : Number(row.transit_days),
    quote_id: row.quote_id == null ? null : String(row.quote_id),
    error_message: row.error_message == null ? null : String(row.error_message),
    created_at: String(row.created_at ?? new Date().toISOString()),
  };
}

export async function insertPriority1FreightQuote(
  input: Omit<Priority1FreightQuoteRecord, "id" | "created_at"> & { id?: string; created_at?: string }
): Promise<Priority1FreightQuoteRecord> {
  const record: Priority1FreightQuoteRecord = {
    id: input.id ?? randomUUID(),
    created_at: input.created_at ?? new Date().toISOString(),
    order_id: input.order_id,
    vendor_id: input.vendor_id,
    origin_zip: input.origin_zip,
    destination_zip: input.destination_zip,
    request_payload: input.request_payload ?? null,
    response_payload: input.response_payload ?? null,
    lowest_rate_cents: input.lowest_rate_cents,
    selected_carrier: input.selected_carrier,
    transit_days: input.transit_days,
    quote_id: input.quote_id,
    error_message: input.error_message,
  };

  const client = db();
  if (!client) {
    memoryDb().quotes.unshift(record);
    return record;
  }

  const { data, error } = await client.from("priority1_freight_quotes").insert(record).select("*").maybeSingle();
  if (error) {
    console.error("priority1 freight quote insert failed", error);
    memoryDb().quotes.unshift(record);
    return record;
  }
  return data ? mapQuote(data as Record<string, unknown>) : record;
}

export async function listPriority1FreightQuotes(orderId: string): Promise<Priority1FreightQuoteRecord[]> {
  const client = db();
  if (!client) {
    return memoryDb().quotes.filter((quote) => quote.order_id === orderId);
  }
  const { data, error } = await client
    .from("priority1_freight_quotes")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false });
  if (error) {
    console.error("priority1 freight quote list failed", error);
    return [];
  }
  return (data ?? []).map((row) => mapQuote(row as Record<string, unknown>));
}

function vendorsForShadowQuote(vendors: VendorRecord[], vendorId?: string | null): VendorRecord[] {
  const active = vendors.filter((vendor) => vendor.active && vendor.warehouse_zips.length);
  if (vendorId) {
    const match = active.find((vendor) => vendor.id === vendorId);
    if (match) return [match];
  }
  return active;
}

export async function runShadowFreightQuotesForOrder(
  input: ShadowQuoteOrderInput,
  options: Priority1ClientOptions = {}
): Promise<
  | Priority1DisabledResult
  | { status: "ok"; quotes: Priority1FreightQuoteRecord[] }
  | { status: "error"; error: string; quotes: Priority1FreightQuoteRecord[] }
> {
  if (!isPriority1Configured(options.apiKey ?? process.env.PRIORITY1_API_KEY)) {
    return priority1DisabledResult();
  }

  const specs = await loadWirePackagingSpecs();
  const packaging = buildCartHandlingUnits(input.items, {
    specs,
    liftgate: input.receivingAccess === "liftgate",
  });

  const accessorials = parseDestinationAccessorials(input.accessorials ?? {});
  const accessorialServices = priority1AccessorialsForDelivery({
    receiving: input.receivingAccess,
    accessorials,
  });

  if (!packaging.readyToRate) {
    const quote = await insertPriority1FreightQuote({
      order_id: input.orderId,
      vendor_id: input.vendorId ?? null,
      origin_zip: null,
      destination_zip: input.destinationZip,
      request_payload: { items: input.items, issues: packaging.issues },
      response_payload: { handlingUnits: packaging.handlingUnits },
      lowest_rate_cents: null,
      selected_carrier: null,
      transit_days: null,
      quote_id: null,
      error_message: packaging.issues.map((issue) => issue.message).join(" ") || "Packaging specs are not ready to rate.",
    });
    return { status: "error", error: quote.error_message || "Packaging specs are not ready to rate.", quotes: [quote] };
  }

  let vendors: VendorRecord[] = [];
  try {
    vendors = vendorsForShadowQuote(await listVendors(), input.vendorId);
  } catch (error) {
    const quote = await insertPriority1FreightQuote({
      order_id: input.orderId,
      vendor_id: input.vendorId ?? null,
      origin_zip: null,
      destination_zip: input.destinationZip,
      request_payload: { items: packaging.items },
      response_payload: null,
      lowest_rate_cents: null,
      selected_carrier: null,
      transit_days: null,
      quote_id: null,
      error_message: error instanceof Error ? error.message : "Unable to load vendor warehouse ZIPs.",
    });
    return { status: "error", error: quote.error_message || "Unable to load vendors.", quotes: [quote] };
  }

  if (!vendors.length) {
    const quote = await insertPriority1FreightQuote({
      order_id: input.orderId,
      vendor_id: input.vendorId ?? null,
      origin_zip: null,
      destination_zip: input.destinationZip,
      request_payload: { items: packaging.items },
      response_payload: null,
      lowest_rate_cents: null,
      selected_carrier: null,
      transit_days: null,
      quote_id: null,
      error_message: "No active vendor warehouse ZIPs are available for shadow rating.",
    });
    return { status: "error", error: quote.error_message || "No vendor origins.", quotes: [quote] };
  }

  const quotes: Priority1FreightQuoteRecord[] = [];
  for (const vendor of vendors) {
    const rated = await rateAcrossWarehouseZips(
      {
        warehouseZips: vendor.warehouse_zips,
        destinationZipCode: input.destinationZip,
        destinationCity: input.destinationCity,
        destinationStateAbbreviation: input.destinationState,
        items: packaging.items,
        accessorialServices,
      },
      options
    );

    if (rated.status === "disabled") return rated;

    if (rated.status === "ok") {
      const winner = rated as MultiOriginRateSuccess;
      quotes.push(
        await insertPriority1FreightQuote({
          order_id: input.orderId,
          vendor_id: vendor.id,
          origin_zip: winner.originZipCode,
          destination_zip: winner.destinationZipCode,
          request_payload: winner.request,
          response_payload: {
            winner: winner.response.raw,
            originResults: winner.originResults.map((result) =>
              result.status === "ok"
                ? { originZipCode: result.originZipCode, lowestRateCents: result.lowestRateCents, quoteId: result.quoteId }
                : { error: result.error, request: result.request }
            ),
            charges: winner.charges,
            liftgateOverLimit: packaging.liftgateOverLimit,
          },
          lowest_rate_cents: winner.lowestRateCents,
          selected_carrier: winner.carrierName,
          transit_days: winner.transitDays,
          quote_id: winner.quoteId,
          error_message: packaging.liftgateOverLimit
            ? "Liftgate requested and at least one handling unit exceeds 2,500 lb."
            : null,
        })
      );
      continue;
    }

    quotes.push(
      await insertPriority1FreightQuote({
        order_id: input.orderId,
        vendor_id: vendor.id,
        origin_zip: null,
        destination_zip: input.destinationZip,
        request_payload: { warehouseZips: vendor.warehouse_zips, items: packaging.items, accessorialServices },
        response_payload: rated.response ?? null,
        lowest_rate_cents: null,
        selected_carrier: null,
        transit_days: null,
        quote_id: null,
        error_message: rated.error,
      })
    );
  }

  const anySuccess = quotes.some((quote) => quote.lowest_rate_cents != null);
  return anySuccess
    ? { status: "ok", quotes }
    : { status: "error", error: quotes[0]?.error_message || "Shadow rating failed.", quotes };
}

export async function runShadowFreightQuotesBestEffort(
  input: ShadowQuoteOrderInput,
  options: Priority1ClientOptions = {}
): Promise<void> {
  try {
    await runShadowFreightQuotesForOrder(input, options);
  } catch (error) {
    console.error("priority1 shadow quote failed", error);
  }
}
