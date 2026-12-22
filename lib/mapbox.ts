export type MapboxAddressParts = {
  full_address: string;
  street: string;
  city: string;
  state: string;
  zip: string;
};

type MapboxContextLayer = {
  name?: string;
  region_code?: string;
  country_code?: string;
};

type MapboxFeatureProperties = {
  name?: string;
  address?: string;
  full_address?: string;
  place_formatted?: string;
  address_number?: string;
  street?: string;
  context?: {
    address?: MapboxContextLayer & { address_number?: string; street_name?: string };
    place?: MapboxContextLayer;
    locality?: MapboxContextLayer;
    region?: MapboxContextLayer;
    postcode?: MapboxContextLayer;
    country?: MapboxContextLayer;
  };
};

const US_STATE_CODES = new Set([
  "AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "IA", "ID",
  "IL", "IN", "KS", "KY", "LA", "MA", "MD", "ME", "MI", "MN", "MO", "MS", "MT", "NC",
  "ND", "NE", "NH", "NJ", "NM", "NV", "NY", "OH", "OK", "OR", "PA", "RI", "SC", "SD",
  "TN", "TX", "UT", "VA", "VT", "WA", "WI", "WV", "WY",
]);

const US_STATE_NAMES: Record<string, string> = {
  alabama: "AL",
  alaska: "AK",
  arizona: "AZ",
  arkansas: "AR",
  california: "CA",
  colorado: "CO",
  connecticut: "CT",
  delaware: "DE",
  "district of columbia": "DC",
  florida: "FL",
  georgia: "GA",
  hawaii: "HI",
  idaho: "ID",
  illinois: "IL",
  indiana: "IN",
  iowa: "IA",
  kansas: "KS",
  kentucky: "KY",
  louisiana: "LA",
  maine: "ME",
  maryland: "MD",
  massachusetts: "MA",
  michigan: "MI",
  minnesota: "MN",
  mississippi: "MS",
  missouri: "MO",
  montana: "MT",
  nebraska: "NE",
  nevada: "NV",
  "new hampshire": "NH",
  "new jersey": "NJ",
  "new mexico": "NM",
  "new york": "NY",
  "north carolina": "NC",
  "north dakota": "ND",
  ohio: "OH",
  oklahoma: "OK",
  oregon: "OR",
  pennsylvania: "PA",
  "rhode island": "RI",
  "south carolina": "SC",
  "south dakota": "SD",
  tennessee: "TN",
  texas: "TX",
  utah: "UT",
  vermont: "VT",
  virginia: "VA",
  washington: "WA",
  "west virginia": "WV",
  wisconsin: "WI",
  wyoming: "WY",
};

export function getMapboxAccessToken(): string {
  return (
    process.env.NEXT_PUBLIC_MAPBOX_ACCESS_TOKEN?.trim() ||
    process.env.NEXT_PUBLIC_MAPBOX_TOKEN?.trim() ||
    ""
  );
}

export function normalizeUsStateCode(value: string | null | undefined): string {
  const raw = (value ?? "").trim();
  if (!raw) return "";
  const upper = raw.toUpperCase();
  if (US_STATE_CODES.has(upper)) return upper;
  const withoutPrefix = upper.replace(/^US-/, "");
  if (US_STATE_CODES.has(withoutPrefix)) return withoutPrefix;
  return US_STATE_NAMES[raw.toLowerCase()] ?? "";
}

export function parseMapboxAddressFeature(
  feature: unknown,
  fallback?: { name?: string; full_address?: string }
): MapboxAddressParts {
  const props = ((feature as { properties?: MapboxFeatureProperties } | null)?.properties ??
    {}) as MapboxFeatureProperties;
  const ctx = props.context ?? {};
  const streetFromContext = [ctx.address?.address_number, ctx.address?.street_name]
    .filter(Boolean)
    .join(" ");
  const street =
    props.address ||
    streetFromContext ||
    [props.address_number, props.street].filter(Boolean).join(" ") ||
    fallback?.name ||
    "";
  const fullAddress = props.full_address || fallback?.full_address || street;
  return {
    full_address: fullAddress,
    street: street || fullAddress,
    city: ctx.place?.name || ctx.locality?.name || "",
    state: normalizeUsStateCode(ctx.region?.region_code || ctx.region?.name),
    zip: (ctx.postcode?.name || "").replace(/-.*$/, ""),
  };
}
