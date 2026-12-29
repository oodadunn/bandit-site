/** Steel wire gauge diameters used for baling wire. Not AWG. */
export const STEEL_GAUGE_DIAMETER_IN: Record<string, number> = {
  "10": 0.135,
  "11": 0.1205,
  "12": 0.1055,
  "12.5": 0.099,
  "13": 0.0915,
  "13.5": 0.086,
  "14": 0.08,
  "14.5": 0.076,
  "15": 0.072,
};

/**
 * Display stroke widths for the proportional gauge bar.
 * Lower gauge number = thicker wire. Anchors match the storefront spec:
 * 15 ga ~1px, 14 ga ~1.5px, 13 ga ~2.25px, 12 ga ~3px, 11 ga ~4px.
 */
export const GAUGE_STROKE_PX: Record<string, number> = {
  "10": 4.75,
  "11": 4,
  "12": 3,
  "12.5": 2.625,
  "13": 2.25,
  "13.5": 1.875,
  "14": 1.5,
  "14.5": 1.25,
  "15": 1,
};

const KNOWN_GAUGES = Object.keys(GAUGE_STROKE_PX)
  .map(Number)
  .sort((a, b) => a - b);

export function normalizeGauge(gauge: number | string): number | null {
  const value = typeof gauge === "number" ? gauge : Number(String(gauge).replace(/[^\d.]/g, ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  return value;
}

export function formatGaugeKey(gauge: number): string {
  return Number.isInteger(gauge) ? String(gauge) : String(gauge);
}

export function formatGaugeMark(gauge: number | string): string {
  const value = normalizeGauge(gauge);
  if (value == null) return String(gauge).toUpperCase();
  return `${formatGaugeKey(value)} GA`;
}

export function gaugeDiameterIn(gauge: number | string): number | null {
  const value = normalizeGauge(gauge);
  if (value == null) return null;
  const exact = STEEL_GAUGE_DIAMETER_IN[formatGaugeKey(value)];
  if (exact != null) return exact;
  return interpolateKnown(value, STEEL_GAUGE_DIAMETER_IN);
}

export function gaugeDiameterLabel(gauge: number | string): string | null {
  const diameter = gaugeDiameterIn(gauge);
  if (diameter == null) return null;
  return `${diameter.toFixed(diameter >= 0.1 ? 4 : 3).replace(/0+$/, "").replace(/\.$/, "")} in`;
}

export function gaugeStrokeWidth(gauge: number | string): number {
  const value = normalizeGauge(gauge);
  if (value == null) return GAUGE_STROKE_PX["14"];
  const exact = GAUGE_STROKE_PX[formatGaugeKey(value)];
  if (exact != null) return exact;
  return interpolateKnown(value, GAUGE_STROKE_PX) ?? GAUGE_STROKE_PX["14"];
}

/**
 * CSS pixel heights for the gauge bar. Whole gauges stay distinct on 1× screens
 * while remaining close to the spec scale (15 ga thin, 11 ga thicker).
 */
export const GAUGE_BAR_DISPLAY_PX: Record<string, number> = {
  "10": 6,
  "11": 5,
  "12": 4,
  "12.5": 3.5,
  "13": 3,
  "13.5": 2.5,
  "14": 2,
  "14.5": 1.5,
  "15": 1,
};

export function gaugeBarDisplayPx(gauge: number | string): number {
  const value = normalizeGauge(gauge);
  if (value == null) return GAUGE_BAR_DISPLAY_PX["14"];
  const exact = GAUGE_BAR_DISPLAY_PX[formatGaugeKey(value)];
  if (exact != null) return exact;
  return Math.max(2, Math.round(interpolateKnown(value, GAUGE_BAR_DISPLAY_PX) ?? GAUGE_BAR_DISPLAY_PX["14"]));
}

export function parsePrimaryGauge(label: string): number | null {
  const match = label.match(/(\d+(?:\.\d+)?)\s*(?:ga|gauge)?/i);
  if (!match) return null;
  return normalizeGauge(match[1]);
}

function interpolateKnown(gauge: number, table: Record<string, number>): number | null {
  if (gauge <= KNOWN_GAUGES[0]) return table[formatGaugeKey(KNOWN_GAUGES[0])] ?? null;
  const last = KNOWN_GAUGES[KNOWN_GAUGES.length - 1];
  if (gauge >= last) return table[formatGaugeKey(last)] ?? null;

  let lower = KNOWN_GAUGES[0];
  let upper = last;
  for (let i = 0; i < KNOWN_GAUGES.length - 1; i += 1) {
    if (gauge >= KNOWN_GAUGES[i] && gauge <= KNOWN_GAUGES[i + 1]) {
      lower = KNOWN_GAUGES[i];
      upper = KNOWN_GAUGES[i + 1];
      break;
    }
  }

  const start = table[formatGaugeKey(lower)];
  const end = table[formatGaugeKey(upper)];
  if (start == null || end == null) return null;
  const t = (gauge - lower) / (upper - lower);
  return start + (end - start) * t;
}
