export type GaugeSpec = {
  gauge: 11 | 12 | 13 | 14;
  slug: `${11 | 12 | 13 | 14}-gauge`;
  diameterIn: string;
  typicalBreakStrengthLb: string;
  typicalUse: string;
};

/** Steel wire gauge diameters and typical published break-strength ranges. Not mill certificates. */
export const PRIMARY_GAUGE_SPECS: GaugeSpec[] = [
  {
    gauge: 11,
    slug: "11-gauge",
    diameterIn: "0.1205 in",
    typicalBreakStrengthLb: "about 850–1,050 lb",
    typicalUse: "Heavier single-loop ties and some horizontal or two-ram applications. Confirm the baler manual before substituting 11 ga for a lighter specified gauge.",
  },
  {
    gauge: 12,
    slug: "12-gauge",
    diameterIn: "0.1055 in",
    typicalBreakStrengthLb: "about 600–800 lb",
    typicalUse: "High-density OCC, plastics, foam, and many extra-deep or high-ram verticals. Also common on two-ram hi-tensile carrier wire.",
  },
  {
    gauge: 13,
    slug: "13-gauge",
    diameterIn: "0.0915 in",
    typicalBreakStrengthLb: "about 450–600 lb",
    typicalUse: "Heavy OCC and mixed loads on 60 in and 72 in vertical balers when 14 ga is stretching or breaking.",
  },
  {
    gauge: 14,
    slug: "14-gauge",
    diameterIn: "0.0800 in",
    typicalBreakStrengthLb: "about 300–450 lb",
    typicalUse: "Standard OCC on many 48 in, 60 in, and 72 in vertical balers. Step up if ties snap or the mill rejects loose bales.",
  },
];

export function getGaugeSpec(gauge: number): GaugeSpec | undefined {
  return PRIMARY_GAUGE_SPECS.find((row) => row.gauge === gauge);
}

export function gaugeHubPath(gauge: number): string | null {
  const spec = getGaugeSpec(gauge);
  return spec ? `/wire/gauge/${spec.slug}` : null;
}

export function parseGaugeSlug(slug: string): GaugeSpec | undefined {
  return PRIMARY_GAUGE_SPECS.find((row) => row.slug === slug);
}
