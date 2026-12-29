import { normalizeUsStateCode } from "@/lib/mapbox";

export type CoverageRegion =
  | "northeast"
  | "southeast"
  | "midwest"
  | "south"
  | "mountain"
  | "west"
  | "noncontiguous";

export type UsCoverageState = {
  code: string;
  name: string;
  region: CoverageRegion;
  standardLtl: boolean;
};

export type CoverageLookupSuccess = {
  ok: true;
  state: UsCoverageState;
  zip: string | null;
  source: "zip" | "code" | "name";
};

export type CoverageLookupFailure = {
  ok: false;
  error: string;
};

export type CoverageLookupResult = CoverageLookupSuccess | CoverageLookupFailure;

export const DEFAULT_COVERAGE_STATE = "TX";

export const US_COVERAGE_STATES: UsCoverageState[] = [
  { code: "AL", name: "Alabama", region: "southeast", standardLtl: true },
  { code: "AK", name: "Alaska", region: "noncontiguous", standardLtl: false },
  { code: "AZ", name: "Arizona", region: "mountain", standardLtl: true },
  { code: "AR", name: "Arkansas", region: "south", standardLtl: true },
  { code: "CA", name: "California", region: "west", standardLtl: true },
  { code: "CO", name: "Colorado", region: "mountain", standardLtl: true },
  { code: "CT", name: "Connecticut", region: "northeast", standardLtl: true },
  { code: "DE", name: "Delaware", region: "northeast", standardLtl: true },
  { code: "DC", name: "District of Columbia", region: "northeast", standardLtl: true },
  { code: "FL", name: "Florida", region: "southeast", standardLtl: true },
  { code: "GA", name: "Georgia", region: "southeast", standardLtl: true },
  { code: "HI", name: "Hawaii", region: "noncontiguous", standardLtl: false },
  { code: "ID", name: "Idaho", region: "mountain", standardLtl: true },
  { code: "IL", name: "Illinois", region: "midwest", standardLtl: true },
  { code: "IN", name: "Indiana", region: "midwest", standardLtl: true },
  { code: "IA", name: "Iowa", region: "midwest", standardLtl: true },
  { code: "KS", name: "Kansas", region: "midwest", standardLtl: true },
  { code: "KY", name: "Kentucky", region: "southeast", standardLtl: true },
  { code: "LA", name: "Louisiana", region: "south", standardLtl: true },
  { code: "ME", name: "Maine", region: "northeast", standardLtl: true },
  { code: "MD", name: "Maryland", region: "northeast", standardLtl: true },
  { code: "MA", name: "Massachusetts", region: "northeast", standardLtl: true },
  { code: "MI", name: "Michigan", region: "midwest", standardLtl: true },
  { code: "MN", name: "Minnesota", region: "midwest", standardLtl: true },
  { code: "MS", name: "Mississippi", region: "south", standardLtl: true },
  { code: "MO", name: "Missouri", region: "midwest", standardLtl: true },
  { code: "MT", name: "Montana", region: "mountain", standardLtl: true },
  { code: "NE", name: "Nebraska", region: "midwest", standardLtl: true },
  { code: "NV", name: "Nevada", region: "west", standardLtl: true },
  { code: "NH", name: "New Hampshire", region: "northeast", standardLtl: true },
  { code: "NJ", name: "New Jersey", region: "northeast", standardLtl: true },
  { code: "NM", name: "New Mexico", region: "mountain", standardLtl: true },
  { code: "NY", name: "New York", region: "northeast", standardLtl: true },
  { code: "NC", name: "North Carolina", region: "southeast", standardLtl: true },
  { code: "ND", name: "North Dakota", region: "midwest", standardLtl: true },
  { code: "OH", name: "Ohio", region: "midwest", standardLtl: true },
  { code: "OK", name: "Oklahoma", region: "south", standardLtl: true },
  { code: "OR", name: "Oregon", region: "west", standardLtl: true },
  { code: "PA", name: "Pennsylvania", region: "northeast", standardLtl: true },
  { code: "RI", name: "Rhode Island", region: "northeast", standardLtl: true },
  { code: "SC", name: "South Carolina", region: "southeast", standardLtl: true },
  { code: "SD", name: "South Dakota", region: "midwest", standardLtl: true },
  { code: "TN", name: "Tennessee", region: "southeast", standardLtl: true },
  { code: "TX", name: "Texas", region: "south", standardLtl: true },
  { code: "UT", name: "Utah", region: "mountain", standardLtl: true },
  { code: "VT", name: "Vermont", region: "northeast", standardLtl: true },
  { code: "VA", name: "Virginia", region: "southeast", standardLtl: true },
  { code: "WA", name: "Washington", region: "west", standardLtl: true },
  { code: "WV", name: "West Virginia", region: "southeast", standardLtl: true },
  { code: "WI", name: "Wisconsin", region: "midwest", standardLtl: true },
  { code: "WY", name: "Wyoming", region: "mountain", standardLtl: true },
];

const STATE_BY_CODE = new Map(US_COVERAGE_STATES.map((state) => [state.code, state]));

const NAME_ALIASES: Record<string, string> = {
  "washington dc": "DC",
  "washington d c": "DC",
  "washington, dc": "DC",
  "washington, d.c.": "DC",
  "d.c.": "DC",
  "d c": "DC",
  "district of columbia": "DC",
};

/** Inclusive ZIP3 ranges for the 50 states + DC. Unlisted prefixes are invalid. */
const ZIP3_RANGES: Array<[number, number, string]> = [
  [5, 5, "NY"],
  [10, 27, "MA"],
  [28, 29, "RI"],
  [30, 38, "NH"],
  [39, 49, "ME"],
  [50, 54, "VT"],
  [55, 55, "MA"],
  [56, 59, "VT"],
  [60, 69, "CT"],
  [70, 89, "NJ"],
  [100, 149, "NY"],
  [150, 196, "PA"],
  [197, 199, "DE"],
  [200, 200, "DC"],
  [201, 201, "VA"],
  [202, 205, "DC"],
  [206, 219, "MD"],
  [220, 246, "VA"],
  [247, 268, "WV"],
  [270, 289, "NC"],
  [290, 299, "SC"],
  [300, 319, "GA"],
  [320, 349, "FL"],
  [350, 369, "AL"],
  [370, 385, "TN"],
  [386, 397, "MS"],
  [398, 399, "GA"],
  [400, 427, "KY"],
  [430, 459, "OH"],
  [460, 479, "IN"],
  [480, 499, "MI"],
  [500, 528, "IA"],
  [530, 549, "WI"],
  [550, 567, "MN"],
  [569, 569, "DC"],
  [570, 577, "SD"],
  [580, 588, "ND"],
  [590, 599, "MT"],
  [600, 629, "IL"],
  [630, 658, "MO"],
  [660, 679, "KS"],
  [680, 693, "NE"],
  [700, 714, "LA"],
  [716, 729, "AR"],
  [730, 732, "OK"],
  [733, 733, "TX"],
  [734, 749, "OK"],
  [750, 799, "TX"],
  [800, 816, "CO"],
  [820, 831, "WY"],
  [832, 838, "ID"],
  [840, 847, "UT"],
  [850, 865, "AZ"],
  [870, 884, "NM"],
  [885, 885, "TX"],
  [889, 898, "NV"],
  [900, 961, "CA"],
  [967, 968, "HI"],
  [970, 979, "OR"],
  [980, 994, "WA"],
  [995, 999, "AK"],
];

const ZIP5_EXCEPTIONS: Record<string, string> = {
  "06390": "NY",
  "20588": "MD",
  "73301": "TX",
  "73344": "TX",
};

const TRANSIT_COPY: Record<CoverageRegion, string> = {
  northeast: "Standard LTL freight to the Northeast typically arrives in 2–4 business days after pickup, shipping from regional distribution points.",
  southeast: "Standard LTL freight to the Southeast typically arrives in 2–4 business days after pickup, shipping from regional distribution points.",
  midwest: "Standard LTL freight to the Midwest typically arrives in 2–4 business days after pickup, shipping from regional distribution points.",
  south: "Standard LTL freight to the South typically arrives in 2–5 business days after pickup, shipping from regional distribution points.",
  mountain: "Standard LTL freight to the Mountain West typically arrives in 3–5 business days after pickup, shipping from regional distribution points.",
  west: "Standard LTL freight to the West Coast typically arrives in 3–5 business days after pickup, shipping from regional distribution points.",
  noncontiguous:
    "Alaska and Hawaii LTL or ocean freight is quoted per order. Transit timing is confirmed on that freight-included quote.",
};

export function getCoverageState(code: string | null | undefined): UsCoverageState | null {
  if (!code) return null;
  return STATE_BY_CODE.get(code.toUpperCase()) ?? null;
}

export function normalizeZip5(value: string | null | undefined): string | null {
  const digits = (value ?? "").replace(/\D/g, "");
  if (digits.length === 5) return digits;
  if (digits.length === 9) return digits.slice(0, 5);
  return null;
}

export function stateFromZip(zip: string | null | undefined): UsCoverageState | null {
  const zip5 = normalizeZip5(zip);
  if (!zip5) return null;
  const exception = ZIP5_EXCEPTIONS[zip5];
  if (exception) return getCoverageState(exception);
  const prefix = Number(zip5.slice(0, 3));
  for (const [start, end, code] of ZIP3_RANGES) {
    if (prefix >= start && prefix <= end) return getCoverageState(code);
  }
  return null;
}

function normalizeLookupText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[.]/g, "")
    .replace(/,/g, " ")
    .replace(/\s+/g, " ");
}

export function resolveCoverageQuery(raw: string | null | undefined): CoverageLookupResult {
  const input = (raw ?? "").trim();
  if (!input) {
    return { ok: false, error: "Enter a state, abbreviation, or 5-digit ZIP." };
  }

  const zip5 = normalizeZip5(input);
  if (zip5 || /^\d[\d\s-]*$/.test(input)) {
    if (!zip5) {
      return { ok: false, error: "Enter a 5-digit US ZIP code." };
    }
    const state = stateFromZip(zip5);
    if (!state) {
      return { ok: false, error: "That ZIP is outside the 50 states and DC." };
    }
    return { ok: true, state, zip: zip5, source: "zip" };
  }

  const alias = NAME_ALIASES[normalizeLookupText(input)];
  const code = alias || normalizeUsStateCode(input);
  const state = getCoverageState(code);
  if (!state) {
    return { ok: false, error: "Enter a US state name, 2-letter code, or 5-digit ZIP." };
  }
  return { ok: true, state, zip: null, source: input.length === 2 ? "code" : "name" };
}

export function coverageHeadline(state: UsCoverageState): string {
  return state.standardLtl ? `WE SHIP TO ${state.name.toUpperCase()}` : "FREIGHT QUOTED ON REQUEST";
}

export function coverageTransitCopy(state: UsCoverageState): string {
  return TRANSIT_COPY[state.region];
}

export function coverageDeliveryCopy(): string {
  return "Dock-high delivery is standard for full pallets and carrier spools. Standard LTL liftgates commonly max out around 2,500 lb, so dock-less buyers can order bundles or split a full pallet.";
}

export function coverageFormatsCopy(): string {
  return "Supported formats include galvanized single-loop bale ties (5-bundle minimum or full pallets), 100 lb black annealed box wire, and 1,800 lb stand / stump / carrier spools.";
}

export function buildQuotePrefillHref(input: { state?: string | null; zip?: string | null }): string {
  const params = new URLSearchParams();
  const zip = normalizeZip5(input.zip);
  const fromZip = zip ? stateFromZip(zip) : null;
  const state = fromZip ?? getCoverageState(normalizeUsStateCode(input.state) || input.state || "");
  if (state) params.set("state", state.code);
  if (zip && fromZip) params.set("zip", zip);
  const query = params.toString();
  return query ? `/quote?${query}` : "/quote";
}

export function parseQuotePrefillParams(input: {
  state?: string | null;
  zip?: string | null;
}): { state: string; zip: string } {
  const zip = normalizeZip5(input.zip) ?? "";
  const fromZip = zip ? stateFromZip(zip) : null;
  const fromState = getCoverageState(normalizeUsStateCode(input.state) || "");
  return {
    state: (fromZip ?? fromState)?.code ?? "",
    zip: fromZip ? zip : "",
  };
}
