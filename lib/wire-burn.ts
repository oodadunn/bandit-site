import { MIN_BUNDLES_PER_SKU, retailQuoteForSku } from "./pricing";
import {
  STUMP_SPOOLS,
  getBoxWire,
  getStumpSpool,
  getWireSku,
  type BoxWire,
  type StumpSpool,
  type WireSku,
} from "./wire-catalog";
import { formatSingleLoopSku } from "./bandit-sku";
import { closestLength, lengthsForGauge, STANDARD_TIES_PER_BUNDLE } from "./wire-selector";

export const WEEKS_PER_MONTH = 4.33;
export const LTL_LIFTGATE_LB = 2500;
export const LIFTGATE_APPROACH_LB = 2000;
export const BALES_PER_WEEK_MIN = 1;
export const BALES_PER_WEEK_MAX = 200;
export const BALES_PER_WEEK_PRESETS = [5, 10, 25, 50, 100, 200] as const;
export const DEFAULT_BALES_PER_WEEK = 25;
export const CLOSED_DOOR_LENGTHS_FT = [13, 14, 15, 16, 17, 18, 19, 20, 21, 22] as const;
export const DEFAULT_CLOSED_DOOR_SIZE: ClosedDoorSize = "60x30";
export const DEFAULT_CLOSED_DOOR_LENGTH_FT = 14;

export type BalerFamily = "vertical" | "horizontal";
export type VerticalClass = "60x30" | "72x30";
export type HorizontalClass = "closed-door" | "open-end-autotie" | "two-ram";
export type ClosedDoorSize = "60x30" | "72x30";
export type MaterialLoad = "occ" | "heavy" | "plastic";
export type WireFormatKind = "single-loop" | "box" | "stump";

export type WireBurnInput = {
  family: BalerFamily;
  verticalClass: VerticalClass;
  horizontalClass: HorizontalClass;
  closedDoorSize: ClosedDoorSize;
  material: MaterialLoad;
  tieLengthFt: number;
  balesPerWeek: number;
};

export const DEFAULT_WIRE_BURN_INPUT: WireBurnInput = {
  family: "vertical",
  verticalClass: "60x30",
  horizontalClass: "closed-door",
  closedDoorSize: DEFAULT_CLOSED_DOOR_SIZE,
  material: "occ",
  tieLengthFt: DEFAULT_CLOSED_DOOR_LENGTH_FT,
  balesPerWeek: DEFAULT_BALES_PER_WEEK,
};

export const VERTICAL_CLASSES: Array<{
  id: VerticalClass;
  title: string;
  line: string;
}> = [
  {
    id: "60x30",
    title: "Standard Mill-Size (60×30)",
    line: "60×30×40–48 in bales · typically 4–6 ties · 14 ft",
  },
  {
    id: "72x30",
    title: "Heavy-Duty (72×30 / 72×40)",
    line: "72×30 or 72×40 · typically 5–6 ties · 14–16 ft",
  },
];

export const HORIZONTAL_CLASSES: Array<{
  id: HorizontalClass;
  title: string;
  line: string;
}> = [
  {
    id: "closed-door",
    title: "Closed-Door Manual-Tie",
    line: "60×30, 72×30, 72×40 · 12–13 ga single-loop ties",
  },
  { id: "open-end-autotie", title: "Open-End Auto-Tie", line: "Box wire or stump / carrier spools" },
  { id: "two-ram", title: "Two-Ram Auto-Tie", line: "Hi-tensile carrier / stump spools" },
];

export const CLOSED_DOOR_SIZES: Array<{
  id: ClosedDoorSize;
  title: string;
  line: string;
}> = [
  { id: "60x30", title: "Standard 60×30", line: "Default 14 ft single-loop ties" },
  { id: "72x30", title: "Heavy-Duty 72×30 / 72×40", line: "Default 16 ft single-loop ties" },
];

export const MATERIAL_LOADS: Array<{
  id: MaterialLoad;
  title: string;
  line: string;
}> = [
  { id: "occ", title: "OCC 14 / 13 ga", line: "Standard cardboard" },
  { id: "heavy", title: "Heavy OCC 13 ga", line: "Dense mixed loads" },
  { id: "plastic", title: "Plastic / HD 12 ga", line: "Plastics, foam, high density" },
];

type SingleLoopSpec = {
  kind: "single-loop";
  sku: string;
  strandsPerBale: number;
  strandLabel: string;
  lengthNote: string;
};

type HorizontalContinuousSpec = {
  kind: "box" | "stump";
  sku: string;
  strandsPerBale: number;
  strandLabel: string;
  baleWidthIn: number;
  baleHeightIn: number;
  gauge: number;
  lengthNote: string;
};

type MachineSpec = SingleLoopSpec | HorizontalContinuousSpec;

const STEEL_LB_PER_FT_FACTOR = 2.6729;
const TIE_OVERLAP_FT = 1;

function clampBalesPerWeek(value: number): number {
  const qty = Math.round(Number(value));
  if (!Number.isFinite(qty)) return DEFAULT_BALES_PER_WEEK;
  return Math.min(BALES_PER_WEEK_MAX, Math.max(BALES_PER_WEEK_MIN, qty));
}

function requireSku(sku: string): WireSku {
  const product = getWireSku(sku);
  if (!product) {
    throw new Error(`Catalog is missing recommended SKU ${sku}`);
  }
  return product;
}

function requireBox(id: string): BoxWire {
  const product = getBoxWire(id);
  if (!product) {
    throw new Error(`Catalog is missing box wire ${id}`);
  }
  return product;
}

function requireSpool(id: string): StumpSpool {
  const product = getStumpSpool(id);
  if (!product) {
    throw new Error(`Catalog is missing stump spool ${id}`);
  }
  return product;
}

export function gaugeDiameterIn(gauge: number): number {
  const diameters: Record<string, number> = {
    "10": 0.135,
    "11": 0.1205,
    "12": 0.1055,
    "12.5": 0.099,
    "13": 0.0915,
    "13.5": 0.086,
    "14": 0.08,
  };
  return diameters[String(gauge)] ?? 0.1055;
}

export function steelWireLbPerFt(gauge: number): number {
  const diameter = gaugeDiameterIn(gauge);
  return STEEL_LB_PER_FT_FACTOR * diameter * diameter;
}

export function closedDoorGauge(material: MaterialLoad): number {
  return material === "plastic" ? 12 : 13;
}

export function defaultClosedDoorLengthFt(size: ClosedDoorSize): number {
  return size === "72x30" ? 16 : 14;
}

export function closedDoorLengthsForGauge(gauge: number): number[] {
  const stocked = new Set(lengthsForGauge(gauge));
  return CLOSED_DOOR_LENGTHS_FT.filter((lengthFt) => stocked.has(lengthFt));
}

export function snapClosedDoorLengthFt(gauge: number, preferred: number): number {
  const available = closedDoorLengthsForGauge(gauge);
  return closestLength(available, preferred) ?? DEFAULT_CLOSED_DOOR_LENGTH_FT;
}

export function closedDoorSku(gauge: number, lengthFt: number): string {
  return formatSingleLoopSku({
    gauge,
    finish: "Galvanized",
    lengthFt,
    tiesPerBundle: STANDARD_TIES_PER_BUNDLE,
  });
}

function verticalSku(verticalClass: VerticalClass, material: MaterialLoad): string {
  if (verticalClass === "72x30") {
    return material === "plastic" ? "BW-SL-12GV-14F-125" : "BW-SL-13GV-14F-125";
  }
  if (material === "plastic") return "BW-SL-12GV-14F-125";
  if (material === "heavy") return "BW-SL-13GV-14F-125";
  return "BW-SL-14GV-14F-125";
}

function verticalStrands(verticalClass: VerticalClass): { strands: number; label: string } {
  if (verticalClass === "60x30") return { strands: 5, label: "Typically 4–6 ties per bale; math uses 5" };
  return { strands: 6, label: "Typically 5–6 ties per bale; math uses 6" };
}

function verticalLengthNote(verticalClass: VerticalClass): string {
  if (verticalClass === "72x30") {
    return "Heavy-duty 72×30 or 72×40 vertical bales typically use 14–16 ft ties. Extra-deep 72×42 chambers need 15–16 ft. Confirm with the current bundle.";
  }
  return "Standard US mill-size 60×30×40–48 in vertical bales typically use 14 ft single-loop ties. Confirm with the current bundle.";
}

export function resolveMachineSpec(input: WireBurnInput): MachineSpec {
  if (input.family === "vertical") {
    const { strands, label } = verticalStrands(input.verticalClass);
    return {
      kind: "single-loop",
      sku: verticalSku(input.verticalClass, input.material),
      strandsPerBale: strands,
      strandLabel: label,
      lengthNote: verticalLengthNote(input.verticalClass),
    };
  }

  if (input.horizontalClass === "closed-door") {
    const gauge = closedDoorGauge(input.material);
    const lengthFt = snapClosedDoorLengthFt(gauge, input.tieLengthFt);
    const sku = closedDoorSku(gauge, lengthFt);
    const sizeLabel = input.closedDoorSize === "72x30" ? "72×30 / 72×40" : "60×30";
    return {
      kind: "single-loop",
      sku,
      strandsPerBale: 5,
      strandLabel: "4–5 ties per bale, one direction only; math uses 5",
      lengthNote: `Closed-door ${sizeLabel} manual-tie machines use ${lengthFt} ft × ${gauge} ga galvanized single-loop ties. Standard 60×30 bales typically start at 14 ft; heavy-duty 72×30 / 72×40 bales typically start at 16 ft. Measure finished bale girth and confirm.`,
    };
  }

  if (input.horizontalClass === "two-ram") {
    return {
      kind: "stump",
      sku: "BW-ST-12HT-1800",
      strandsPerBale: 6,
      strandLabel: "Continuous auto-tie · typically 6 carrier wires",
      baleWidthIn: 60,
      baleHeightIn: 48,
      gauge: 12,
      lengthNote:
        "Two-ram machines use stand / carrier / stump wire, not 100 lb box wire and not single-loop ties. Quote 11–12 ga hi-tensile galvanized or 10–11 ga black annealed spools.",
    };
  }

  return {
    kind: "box",
    sku: "BW-BX-12BA-100",
    strandsPerBale: 4,
    strandLabel: "Continuous auto-tie · typically 4 wires",
    baleWidthIn: 42,
    baleHeightIn: 30,
    gauge: 12,
    lengthNote:
      "Open-end auto-tie horizontals use 11–12 ga black annealed box wire or stump / carrier spools, never single-loop bale ties.",
  };
}

export type LiftgateStatus = "ok" | "approaching" | "over";

export type SingleLoopBurnResult = {
  kind: "single-loop";
  product: WireSku;
  strandsPerBale: number;
  strandLabel: string;
  lengthNote: string;
  balesPerWeek: number;
  balesPerMonth: number;
  tiesPerMonth: number;
  bundlesPerMonth: number;
  orderBundles: number;
  shipmentWeightLb: number;
  liftgate: LiftgateStatus;
  underPalletUnitCents: number;
  fullPalletUnitCents: number | null;
  bundlesPerGaylord: number | null;
  monthlyBundleCostCents: number;
  palletMonths: number | null;
  palletCostCents: number | null;
  recommendPallet: boolean;
  cadence: string;
  quoteHref: string;
  catalogHref: string;
  secondaryHref: string;
  secondaryLabel: string;
};

export type ContinuousBurnResult = {
  kind: "box" | "stump";
  sku: string;
  name: string;
  gauge: number;
  finish: string;
  packageWeightLb: number;
  strandsPerBale: number;
  strandLabel: string;
  lengthNote: string;
  balesPerWeek: number;
  balesPerMonth: number;
  wireFtPerBale: number;
  lbPerBale: number;
  lbPerMonth: number;
  packagesPerMonth: number;
  shipmentWeightLb: number;
  liftgate: LiftgateStatus;
  cadence: string;
  quoteHref: string;
  catalogHref: string;
  secondaryHref: string;
  secondaryLabel: string;
  alternateSku: string | null;
  alternateName: string | null;
  alternateQuoteHref: string | null;
};

export type WireBurnResult = SingleLoopBurnResult | ContinuousBurnResult;

export function liftgateStatus(weightLb: number): LiftgateStatus {
  if (weightLb >= LTL_LIFTGATE_LB) return "over";
  if (weightLb >= LIFTGATE_APPROACH_LB) return "approaching";
  return "ok";
}

export function monthlyTieCount(balesPerWeek: number, strandsPerBale: number): number {
  return clampBalesPerWeek(balesPerWeek) * strandsPerBale * WEEKS_PER_MONTH;
}

export function bundlesForTies(tiesPerMonth: number, tiesPerBundle: number): number {
  const perBundle = tiesPerBundle > 0 ? tiesPerBundle : STANDARD_TIES_PER_BUNDLE;
  return Math.ceil(tiesPerMonth / perBundle);
}

function cadenceForWeight(weightLb: number, packagesPerMonth: number, unitLabel: string): string {
  if (weightLb >= LTL_LIFTGATE_LB) {
    return `Monthly burn is about ${Math.round(weightLb).toLocaleString()} lb. Split into bi-weekly shipments or confirm dock receiving before a full monthly drop.`;
  }
  if (packagesPerMonth <= 5 && unitLabel === "bundles") {
    return "Order the 5-bundle minimum monthly, or set a bi-weekly / monthly auto-delivery once you are an existing customer.";
  }
  return `Plan a monthly shipment of ${packagesPerMonth} ${unitLabel}, about ${Math.round(weightLb).toLocaleString()} lb before pallet packaging.`;
}

function continuousWireFtPerBale(strands: number, widthIn: number, heightIn: number): number {
  const girthFt = (2 * (widthIn + heightIn)) / 12;
  return strands * (girthFt + TIE_OVERLAP_FT);
}

export function calculateWireBurn(raw: WireBurnInput): WireBurnResult {
  const closedDoorSize = raw.closedDoorSize === "72x30" ? "72x30" : "60x30";
  const gauge = closedDoorGauge(raw.material);
  const input: WireBurnInput = {
    ...raw,
    closedDoorSize,
    tieLengthFt: snapClosedDoorLengthFt(gauge, raw.tieLengthFt ?? defaultClosedDoorLengthFt(closedDoorSize)),
    balesPerWeek: clampBalesPerWeek(raw.balesPerWeek),
  };
  const spec = resolveMachineSpec(input);
  const balesPerMonth = input.balesPerWeek * WEEKS_PER_MONTH;

  if (spec.kind === "single-loop") {
    const product = requireSku(spec.sku);
    const tiesPerMonth = monthlyTieCount(input.balesPerWeek, spec.strandsPerBale);
    const bundlesPerMonth = bundlesForTies(tiesPerMonth, product.tiesPerBundle);
    const orderBundles = Math.max(MIN_BUNDLES_PER_SKU, bundlesPerMonth);
    const quote = retailQuoteForSku(product, orderBundles);
    const shipmentWeightLb = orderBundles * product.weightLb;
    const palletQty = product.bundlesPerGaylord;
    const palletCostCents = quote.fullPalletTotalCents;
    const monthlyBundleCostCents = quote.underPalletUnitCents * orderBundles;
    const palletMonths =
      palletQty != null && bundlesPerMonth > 0 ? palletQty / bundlesPerMonth : null;
    const recommendPallet =
      palletQty != null &&
      palletCostCents != null &&
      (orderBundles >= palletQty ||
        (palletMonths != null && palletMonths <= 3 && palletCostCents < quote.underPalletUnitCents * palletQty));

    return {
      kind: "single-loop",
      product,
      strandsPerBale: spec.strandsPerBale,
      strandLabel: spec.strandLabel,
      lengthNote: spec.lengthNote,
      balesPerWeek: input.balesPerWeek,
      balesPerMonth,
      tiesPerMonth,
      bundlesPerMonth,
      orderBundles,
      shipmentWeightLb,
      liftgate: liftgateStatus(shipmentWeightLb),
      underPalletUnitCents: quote.underPalletUnitCents,
      fullPalletUnitCents: quote.fullPalletUnitCents,
      bundlesPerGaylord: palletQty,
      monthlyBundleCostCents,
      palletMonths,
      palletCostCents,
      recommendPallet: Boolean(recommendPallet && palletQty != null && orderBundles < palletQty),
      cadence: cadenceForWeight(shipmentWeightLb, orderBundles, "bundles"),
      quoteHref: `/quote?sku=${encodeURIComponent(product.sku)}&qty=${orderBundles}`,
      catalogHref: `/wire/order?sku=${encodeURIComponent(product.sku)}&qty=${orderBundles}`,
      secondaryHref: `/wire/products/${encodeURIComponent(product.sku)}`,
      secondaryLabel: "View matching SKU",
    };
  }

  const wireFtPerBale = continuousWireFtPerBale(spec.strandsPerBale, spec.baleWidthIn, spec.baleHeightIn);
  const lbPerBale = wireFtPerBale * steelWireLbPerFt(spec.gauge);
  const lbPerMonth = lbPerBale * balesPerMonth;

  if (spec.kind === "box") {
    const box = requireBox(spec.sku);
    const packagesPerMonth = Math.max(1, Math.ceil(lbPerMonth / box.weightLb));
    const shipmentWeightLb = packagesPerMonth * box.weightLb;
    const stump = STUMP_SPOOLS.find((row) => row.gauge === 12 && row.finish === "High Tensile") ?? STUMP_SPOOLS[0];
    return {
      kind: "box",
      sku: box.id,
      name: box.name,
      gauge: box.gauge,
      finish: box.finish,
      packageWeightLb: box.weightLb,
      strandsPerBale: spec.strandsPerBale,
      strandLabel: spec.strandLabel,
      lengthNote: spec.lengthNote,
      balesPerWeek: input.balesPerWeek,
      balesPerMonth,
      wireFtPerBale,
      lbPerBale,
      lbPerMonth,
      packagesPerMonth,
      shipmentWeightLb,
      liftgate: liftgateStatus(shipmentWeightLb),
      cadence: cadenceForWeight(shipmentWeightLb, packagesPerMonth, "boxes"),
      quoteHref: `/quote?service=box&sku=${encodeURIComponent(box.id)}&qty=${packagesPerMonth}`,
      catalogHref: `/quote?service=box&sku=${encodeURIComponent(box.id)}&qty=${packagesPerMonth}`,
      secondaryHref: "/wire/stump",
      secondaryLabel: "View stump / carrier wire",
      alternateSku: stump?.id ?? null,
      alternateName: stump?.name ?? null,
      alternateQuoteHref: stump ? `/quote?service=stump&sku=${encodeURIComponent(stump.id)}&qty=1` : null,
    };
  }

  const spool = requireSpool(spec.sku);
  const packagesPerMonth = Math.max(1, Math.ceil(lbPerMonth / spool.weightLb));
  const shipmentWeightLb = packagesPerMonth * spool.weightLb;
  return {
    kind: "stump",
    sku: spool.id,
    name: spool.name,
    gauge: spool.gauge,
    finish: spool.finish,
    packageWeightLb: spool.weightLb,
    strandsPerBale: spec.strandsPerBale,
    strandLabel: spec.strandLabel,
    lengthNote: spec.lengthNote,
    balesPerWeek: input.balesPerWeek,
    balesPerMonth,
    wireFtPerBale,
    lbPerBale,
    lbPerMonth,
    packagesPerMonth,
    shipmentWeightLb,
    liftgate: liftgateStatus(shipmentWeightLb),
    cadence: cadenceForWeight(shipmentWeightLb, packagesPerMonth, packagesPerMonth === 1 ? "spool" : "spools"),
    quoteHref: `/quote?service=stump&sku=${encodeURIComponent(spool.id)}&qty=${packagesPerMonth}`,
    catalogHref: `/quote?service=stump&sku=${encodeURIComponent(spool.id)}&qty=${packagesPerMonth}`,
    secondaryHref: "/wire/stump",
    secondaryLabel: "View stump wire",
    alternateSku: "BW-ST-11HT-1800",
    alternateName: "11 GA High Tensile Spool",
    alternateQuoteHref: "/quote?service=stump&sku=BW-ST-11HT-1800&qty=1",
  };
}

export function catalogHasCalculatorSkus(): boolean {
  const ids = [
    "BW-SL-14GV-14F-125",
    "BW-SL-13GV-14F-125",
    "BW-SL-12GV-14F-125",
    "BW-SL-13GV-16F-125",
    "BW-SL-12GV-16F-125",
    "BW-BX-12BA-100",
    "BW-ST-12HT-1800",
    "BW-ST-11HT-1800",
  ];
  const closedDoorSkus = [12, 13].flatMap((gauge) =>
    closedDoorLengthsForGauge(gauge).map((lengthFt) => closedDoorSku(gauge, lengthFt))
  );
  return [...ids, ...closedDoorSkus].every((id) => Boolean(getWireSku(id) || getBoxWire(id) || getStumpSpool(id)));
}
