import type { Priority1HandlingItem } from "@/lib/freight/packaging";
import {
  PRIORITY1_ACCESSORIAL_CODES,
  type Priority1AccessorialCode,
} from "@/lib/freight/accessorials";

export const PRIORITY1_API_BASE_URL = "https://api.priority1.com";
export const PRIORITY1_RATES_PATH = "/v2/ltl/quotes/rates";
export const PRIORITY1_SUGGESTED_CLASS_PATH = "/v2/ltl/quotes/suggestedclass";

export type Priority1AccessorialService = { code: Priority1AccessorialCode | string };

export type Priority1RateQuoteRequest = {
  originCity?: string | null;
  originStateAbbreviation?: string | null;
  originZipCode: string;
  originCountryCode?: string | null;
  destinationCity?: string | null;
  destinationStateAbbreviation?: string | null;
  destinationZipCode: string;
  destinationCountryCode?: string | null;
  pickupDate: string;
  items: Priority1HandlingItem[];
  accessorialServices?: Priority1AccessorialService[] | null;
  apiConfiguration?: { timeout?: number } | null;
};

export type Priority1SuggestedClassRequest = {
  totalWeight: number;
  width: number;
  height: number;
  length: number;
  units: number;
};

export type Priority1Charge = {
  code: string | null;
  description: string | null;
  amount: number | null;
};

export type Priority1ParsedRate = {
  id: number | null;
  carrierName: string | null;
  carrierCode: string | null;
  serviceLevel: string | null;
  transitDays: number | null;
  total: number;
  totalCents: number;
  charges: Priority1Charge[];
  carrierQuoteNumber: string | null;
};

export type Priority1RateQuoteResponse = {
  id: number | null;
  rateQuotes: Priority1ParsedRate[];
  invalidRateQuotes: Array<{
    carrierCode: string | null;
    carrierName: string | null;
    errorMessages: string[];
  }>;
  messages: string[];
  raw: unknown;
};

export type Priority1DisabledResult = {
  status: "disabled";
  reason: string;
};

export type Priority1ErrorResult = {
  status: "error";
  error: string;
  httpStatus?: number;
  request?: Priority1RateQuoteRequest | Priority1SuggestedClassRequest;
  response?: unknown;
};

export type Priority1RatesSuccess = {
  status: "ok";
  originZipCode: string;
  destinationZipCode: string;
  quoteId: string | null;
  carrierName: string | null;
  carrierCode: string | null;
  transitDays: number | null;
  lowestRate: number;
  lowestRateCents: number;
  charges: Priority1Charge[];
  rates: Priority1ParsedRate[];
  request: Priority1RateQuoteRequest;
  response: Priority1RateQuoteResponse;
};

export type Priority1SuggestedClassSuccess = {
  status: "ok";
  suggestedClass: string | null;
  request: Priority1SuggestedClassRequest;
  response: unknown;
};

export type Priority1ClientOptions = {
  apiKey?: string | null;
  fetchImpl?: typeof fetch;
  baseUrl?: string;
};

export type MultiOriginRateInput = {
  warehouseZips: string[];
  destinationZipCode: string;
  destinationCity?: string | null;
  destinationStateAbbreviation?: string | null;
  items: Priority1HandlingItem[];
  accessorialServices?: Priority1AccessorialService[] | null;
  pickupDate?: string;
};

export type MultiOriginRateSuccess = Priority1RatesSuccess & {
  originResults: Array<Priority1RatesSuccess | Priority1ErrorResult>;
};

function envApiKey(): string | null {
  const key = process.env.PRIORITY1_API_KEY?.trim();
  return key ? key : null;
}

export function isPriority1Configured(apiKey: string | null | undefined = envApiKey()): boolean {
  return Boolean(apiKey?.trim());
}

export function priority1DisabledResult(): Priority1DisabledResult {
  return {
    status: "disabled",
    reason: "PRIORITY1_API_KEY is not configured. Priority1 quoting stays off.",
  };
}

export function normalizeZip(value: string | null | undefined): string | null {
  const digits = String(value ?? "").replace(/\D/g, "");
  if (digits.length < 5) return null;
  return digits.slice(0, 5);
}

export function defaultPickupDate(from = new Date()): string {
  const next = new Date(from);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 19);
}

export function dollarsToCents(amount: number): number {
  return Math.round(amount * 100);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function asNumber(value: unknown): number | null {
  if (value == null || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function asString(value: unknown): string | null {
  if (value == null) return null;
  const text = String(value).trim();
  return text ? text : null;
}

export function buildRateQuoteRequest(input: {
  originZipCode: string;
  destinationZipCode: string;
  items: Priority1HandlingItem[];
  pickupDate?: string;
  originCity?: string | null;
  originStateAbbreviation?: string | null;
  destinationCity?: string | null;
  destinationStateAbbreviation?: string | null;
  accessorialServices?: Priority1AccessorialService[] | null;
}): Priority1RateQuoteRequest {
  const originZipCode = normalizeZip(input.originZipCode);
  const destinationZipCode = normalizeZip(input.destinationZipCode);
  if (!originZipCode) throw new Error("Origin ZIP must be a 5-digit US ZIP code.");
  if (!destinationZipCode) throw new Error("Destination ZIP must be a 5-digit US ZIP code.");
  if (!input.items.length) throw new Error("At least one handling unit is required to request LTL rates.");

  const accessorialServices = (input.accessorialServices ?? [])
    .map((row) => ({ code: String(row.code || "").trim().toUpperCase() }))
    .filter((row) => row.code);

  return {
    originCity: input.originCity ?? null,
    originStateAbbreviation: input.originStateAbbreviation ?? null,
    originZipCode,
    originCountryCode: "US",
    destinationCity: input.destinationCity ?? null,
    destinationStateAbbreviation: input.destinationStateAbbreviation ?? null,
    destinationZipCode,
    destinationCountryCode: "US",
    pickupDate: input.pickupDate || defaultPickupDate(),
    items: input.items,
    accessorialServices: accessorialServices.length ? accessorialServices : null,
    apiConfiguration: null,
  };
}

export function buildSuggestedClassRequest(input: Priority1SuggestedClassRequest): Priority1SuggestedClassRequest {
  if (![input.totalWeight, input.width, input.height, input.length, input.units].every((n) => Number.isFinite(n) && n > 0)) {
    throw new Error("Suggested class requires positive weight, dimensions, and units.");
  }
  return {
    totalWeight: input.totalWeight,
    width: input.width,
    height: input.height,
    length: input.length,
    units: Math.floor(input.units),
  };
}

function parseCharges(value: unknown): Priority1Charge[] {
  if (!Array.isArray(value)) return [];
  return value.map((row) => {
    const charge = asRecord(row) ?? {};
    return {
      code: asString(charge.code),
      description: asString(charge.description),
      amount: asNumber(charge.amount),
    };
  });
}

export function parseRateQuote(value: unknown): Priority1ParsedRate | null {
  const row = asRecord(value);
  if (!row) return null;
  const detail = asRecord(row.rateQuoteDetail) ?? {};
  const total = asNumber(detail.total);
  if (total == null || total <= 0) return null;
  return {
    id: asNumber(row.id),
    carrierName: asString(row.carrierName),
    carrierCode: asString(row.carrierCode),
    serviceLevel: asString(row.serviceLevel),
    transitDays: asNumber(row.transitDays),
    total,
    totalCents: dollarsToCents(total),
    charges: parseCharges(detail.charges),
    carrierQuoteNumber: asString(row.carrierQuoteNumber),
  };
}

export function parseRateQuoteResponse(payload: unknown): Priority1RateQuoteResponse {
  const row = asRecord(payload) ?? {};
  const rateQuotes = Array.isArray(row.rateQuotes)
    ? row.rateQuotes.map(parseRateQuote).filter((rate): rate is Priority1ParsedRate => Boolean(rate))
    : [];
  const invalidRateQuotes = Array.isArray(row.invalidRateQuotes)
    ? row.invalidRateQuotes.map((item) => {
        const invalid = asRecord(item) ?? {};
        const errorMessages = Array.isArray(invalid.errorMessages)
          ? invalid.errorMessages
              .map((message) => asString(asRecord(message)?.text) || asString(message))
              .filter((text): text is string => Boolean(text))
          : [];
        return {
          carrierCode: asString(invalid.carrierCode),
          carrierName: asString(invalid.carrierName),
          errorMessages,
        };
      })
    : [];
  const messages = Array.isArray(row.messages)
    ? row.messages
        .map((message) => asString(asRecord(message)?.text) || asString(message))
        .filter((text): text is string => Boolean(text))
    : [];
  return {
    id: asNumber(row.id),
    rateQuotes,
    invalidRateQuotes,
    messages,
    raw: payload,
  };
}

export function selectLowestValidRate(rates: Priority1ParsedRate[]): Priority1ParsedRate | null {
  if (!rates.length) return null;
  return [...rates].sort((a, b) => {
    if (a.totalCents !== b.totalCents) return a.totalCents - b.totalCents;
    const aDays = a.transitDays ?? Number.POSITIVE_INFINITY;
    const bDays = b.transitDays ?? Number.POSITIVE_INFINITY;
    return aDays - bDays;
  })[0];
}

export function parseSuggestedClassResponse(payload: unknown): string | null {
  return asString(asRecord(payload)?.suggestedClass);
}

async function priority1Fetch(
  path: string,
  body: unknown,
  options: Priority1ClientOptions
): Promise<{ ok: true; payload: unknown } | { ok: false; error: string; httpStatus?: number; payload?: unknown }> {
  const apiKey = (options.apiKey ?? envApiKey())?.trim();
  if (!apiKey) {
    return { ok: false, error: priority1DisabledResult().reason };
  }
  const fetchImpl = options.fetchImpl ?? fetch;
  const baseUrl = (options.baseUrl ?? PRIORITY1_API_BASE_URL).replace(/\/$/, "");
  try {
    const response = await fetchImpl(`${baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-API-KEY": apiKey,
      },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message =
        asString(asRecord(payload)?.text) ||
        asString(asRecord(payload)?.message) ||
        `Priority1 request failed with HTTP ${response.status}.`;
      return { ok: false, error: message, httpStatus: response.status, payload };
    }
    return { ok: true, payload };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Priority1 request failed." };
  }
}

function successFromResponse(
  request: Priority1RateQuoteRequest,
  parsed: Priority1RateQuoteResponse
): Priority1RatesSuccess | Priority1ErrorResult {
  const lowest = selectLowestValidRate(parsed.rateQuotes);
  if (!lowest) {
    return {
      status: "error",
      error: "Priority1 returned no valid LTL rates.",
      request,
      response: parsed.raw,
    };
  }
  return {
    status: "ok",
    originZipCode: request.originZipCode,
    destinationZipCode: request.destinationZipCode,
    quoteId: parsed.id == null ? null : String(parsed.id),
    carrierName: lowest.carrierName,
    carrierCode: lowest.carrierCode,
    transitDays: lowest.transitDays,
    lowestRate: lowest.total,
    lowestRateCents: lowest.totalCents,
    charges: lowest.charges,
    rates: parsed.rateQuotes,
    request,
    response: parsed,
  };
}

export async function requestLtlRates(
  input: Parameters<typeof buildRateQuoteRequest>[0],
  options: Priority1ClientOptions = {}
): Promise<Priority1DisabledResult | Priority1RatesSuccess | Priority1ErrorResult> {
  if (!isPriority1Configured(options.apiKey ?? envApiKey())) return priority1DisabledResult();
  let request: Priority1RateQuoteRequest;
  try {
    request = buildRateQuoteRequest(input);
  } catch (error) {
    return { status: "error", error: error instanceof Error ? error.message : "Invalid rate request." };
  }
  const result = await priority1Fetch(PRIORITY1_RATES_PATH, request, options);
  if (!result.ok) {
    return {
      status: "error",
      error: result.error,
      httpStatus: result.httpStatus,
      request,
      response: result.payload,
    };
  }
  return successFromResponse(request, parseRateQuoteResponse(result.payload));
}

export async function requestSuggestedClass(
  input: Priority1SuggestedClassRequest,
  options: Priority1ClientOptions = {}
): Promise<Priority1DisabledResult | Priority1SuggestedClassSuccess | Priority1ErrorResult> {
  if (!isPriority1Configured(options.apiKey ?? envApiKey())) return priority1DisabledResult();
  let request: Priority1SuggestedClassRequest;
  try {
    request = buildSuggestedClassRequest(input);
  } catch (error) {
    return { status: "error", error: error instanceof Error ? error.message : "Invalid suggested class request." };
  }
  const result = await priority1Fetch(PRIORITY1_SUGGESTED_CLASS_PATH, request, options);
  if (!result.ok) {
    return {
      status: "error",
      error: result.error,
      httpStatus: result.httpStatus,
      request,
      response: result.payload,
    };
  }
  return {
    status: "ok",
    suggestedClass: parseSuggestedClassResponse(result.payload),
    request,
    response: result.payload,
  };
}

export async function rateAcrossWarehouseZips(
  input: MultiOriginRateInput,
  options: Priority1ClientOptions = {}
): Promise<Priority1DisabledResult | MultiOriginRateSuccess | Priority1ErrorResult> {
  if (!isPriority1Configured(options.apiKey ?? envApiKey())) return priority1DisabledResult();

  const destinationZipCode = normalizeZip(input.destinationZipCode);
  if (!destinationZipCode) {
    return { status: "error", error: "Destination ZIP must be a 5-digit US ZIP code." };
  }

  const origins = Array.from(
    new Set(input.warehouseZips.map((zip) => normalizeZip(zip)).filter((zip): zip is string => Boolean(zip)))
  );
  if (!origins.length) {
    return { status: "error", error: "Vendor warehouse ZIPs are required to rate Priority1 origins." };
  }

  const originResults = await Promise.all(
    origins.map((originZipCode) =>
      requestLtlRates(
        {
          originZipCode,
          destinationZipCode,
          destinationCity: input.destinationCity,
          destinationStateAbbreviation: input.destinationStateAbbreviation,
          items: input.items,
          accessorialServices: input.accessorialServices,
          pickupDate: input.pickupDate,
        },
        options
      )
    )
  );

  const successes = originResults.filter((result): result is Priority1RatesSuccess => result.status === "ok");
  if (!successes.length) {
    const firstError = originResults.find((result) => result.status === "error");
    return {
      status: "error",
      error: firstError && firstError.status === "error" ? firstError.error : "No warehouse origin returned a valid Priority1 rate.",
      response: originResults,
    };
  }

  const winner = [...successes].sort((a, b) => {
    if (a.lowestRateCents !== b.lowestRateCents) return a.lowestRateCents - b.lowestRateCents;
    const aDays = a.transitDays ?? Number.POSITIVE_INFINITY;
    const bDays = b.transitDays ?? Number.POSITIVE_INFINITY;
    return aDays - bDays;
  })[0];

  return {
    ...winner,
    originResults: originResults.filter(
      (result): result is Priority1RatesSuccess | Priority1ErrorResult => result.status !== "disabled"
    ),
  };
}

export function isPriority1AccessorialCode(value: string): value is Priority1AccessorialCode {
  return (PRIORITY1_ACCESSORIAL_CODES as readonly string[]).includes(value);
}
