export type OemVerticalRow = {
  manufacturer: string;
  models: string;
  baleSize: string;
  baleWeight: string;
  tieSlots: string;
  recommendedWire: string;
  ramForce?: string;
  horsepower?: string;
  orderSkus?: string[];
  finderGauge?: string;
  finderLength?: string;
  finderTies?: string;
};

export type OemHorizontalRow = {
  manufacturer: string;
  models: string;
  balerType: string;
  crossSection: string;
  feedSystem: string;
  recommendedWire: string;
};

/** Max-Pak brochure lists bale size as depth × height × width. */
export const MAX_PAK_BALE_SIZE_NOTE =
  'Max-Pak lists bale size as depth × height × width. A 30" × 48" × 60" bale is 60" wide × 30" deep × 48" high; 48" and 72" Max-Pak verticals use the same depth × height pattern with a different width. MP7242 is 42" deep.';

export const OEM_48X30: OemVerticalRow[] = [
  {
    manufacturer: "Max-Pak",
    models: "MP48HD-10",
    baleSize: '30" × 48" × 48"',
    baleWeight: "Up to 900 lbs",
    tieSlots: "4",
    ramForce: "62,203 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "13–14 ft × 14 ga (standard OCC) or 13 ga (heavy OCC / mixed) galvanized single-loop bale ties, 4 single-direction ties",
    orderSkus: ["1414GV125", "1413GV125", "1313GV125", "1314GV250"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC or mixed loads",
    finderLength: "13–14 ft single-loop",
    finderTies: "4 ties per bale, one direction only",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP48HD-15",
    baleSize: '30" × 48" × 48"',
    baleWeight: "Up to 1,000 lbs",
    tieSlots: "4",
    ramForce: "66,444 lbs",
    horsepower: "15 hp",
    recommendedWire:
      "13–14 ft × 14 ga or 13 ga galvanized single-loop bale ties, 4 single-direction ties",
    orderSkus: ["1414GV125", "1413GV125", "1313GV125", "1314GV250"],
    finderGauge: "14 ga or 13 ga",
    finderLength: "13–14 ft single-loop",
    finderTies: "4 ties per bale, one direction only",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP4820-66-7",
    baleSize: '30" × 48" × 48"',
    baleWeight: "Up to 1,100 lbs",
    tieSlots: "4–5",
    ramForce: "90,438 lbs",
    horsepower: "20 hp (high-density)",
    recommendedWire:
      "13–14 ft × 13 ga or 12 ga (high-density / plastics) galvanized single-loop bale ties, 4–5 single-direction ties",
    orderSkus: ["1413GV125", "1412GV125", "1313GV125", "1312GV125"],
    finderGauge: "13 ga, or 12 ga for high-density loads and plastics",
    finderLength: "13–14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
  },
];

export const OEM_60X30: OemVerticalRow[] = [
  {
    manufacturer: "Marathon",
    models: "V-6030 / V-6030HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "900 – 1,100+ lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
    orderSkus: ["1413GV125", "1414GV125"],
  },
  {
    manufacturer: "Max-Pak",
    models: "MP60HD-10",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,000 lbs",
    tieSlots: "4–5",
    ramForce: "62,203 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 14 ga (standard OCC) or 13 ga (heavy OCC) galvanized single-loop bale ties, 4–5 single-direction ties",
    orderSkus: ["1414GV125", "1413GV125"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP60HD-15",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,100 lbs",
    tieSlots: "4–5",
    ramForce: "66,444 lbs",
    horsepower: "15 hp",
    recommendedWire:
      "14 ft × 14 ga or 13 ga galvanized single-loop bale ties, 4–5 single-direction ties",
    orderSkus: ["1414GV125", "1413GV125"],
    finderGauge: "14 ga or 13 ga",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP6020-66-7",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,200 lbs",
    tieSlots: "5",
    ramForce: "90,438 lbs",
    horsepower: "20 hp (high-density)",
    recommendedWire:
      "14 ft × 13 ga or 12 ga galvanized single-loop bale ties, 5 single-direction ties",
    orderSkus: ["1413GV125", "1412GV125"],
    finderGauge: "13 ga or 12 ga",
    finderLength: "14 ft single-loop",
    finderTies: "5 ties per bale, one direction only",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP6020-52-8",
    baleSize: '30" × 48" × 60"',
    baleWeight: "Up to 1,300 lbs",
    tieSlots: "5",
    ramForce: "118,124 lbs",
    horsepower: "20 hp (ultra high-density)",
    recommendedWire:
      "14 ft × 12 ga or 13 ga galvanized single-loop bale ties, 5 single-direction ties. High ram force suits dense OCC, HDPE, shrink film, or non-ferrous.",
    orderSkus: ["1412GV125", "1413GV125"],
    finderGauge: "12 ga or 13 ga for dense OCC, HDPE, shrink film, or non-ferrous",
    finderLength: "14 ft single-loop",
    finderTies: "5 ties per bale, one direction only",
  },
  {
    manufacturer: "PTR",
    models: "2300HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "Up to 1,100 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
    orderSkus: ["1413GV125", "1414GV125"],
  },
  {
    manufacturer: "PTR",
    models: "3400HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "1,000 – 1,300 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties (14 ga for lighter OCC)",
    orderSkus: ["1413GV125", "1414GV125"],
  },
  {
    manufacturer: "BACE",
    models: "V63 / V63HD (V63-865)",
    baleSize: '60" × 30" × 48"',
    baleWeight: "1,000 – 1,200 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
    orderSkus: ["1413GV125", "1414GV125"],
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-60 / VB-60HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "900 – 1,100+ lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
    orderSkus: ["1413GV125", "1414GV125"],
  },
];

export const OEM_72X30: OemVerticalRow[] = [
  {
    manufacturer: "Marathon",
    models: "V-7230 / V-7230HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "1,100 – 1,300 lbs",
    tieSlots: "5–6",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties (14 ga for light OCC)",
    orderSkus: ["1413GV125", "1414GV125"],
  },
  {
    manufacturer: "Max-Pak",
    models: "MP7230",
    baleSize: '30" × 48" × 72"',
    baleWeight: "Up to 1,100 lbs",
    tieSlots: "5–6",
    ramForce: "66,444 lbs",
    horsepower: "15 hp",
    recommendedWire:
      "14 ft × 13 ga or 14 ga galvanized single-loop bale ties, 5–6 single-direction ties",
    orderSkus: ["1413GV125", "1414GV125"],
    finderGauge: "13 ga or 14 ga",
    finderLength: "14 ft single-loop",
    finderTies: "5–6 ties per bale, one direction only",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP7242 (extra-deep)",
    baleSize: '42" × 48" × 72"',
    baleWeight: "Up to 1,350 lbs",
    tieSlots: "5–6",
    ramForce: "90,438 lbs",
    horsepower: "20 hp",
    recommendedWire:
      "15–16 ft × 13 ga or 12 ga galvanized single-loop bale ties, 5–6 single-direction ties. The 42 in chamber raises bale circumference to about 180 in (15 ft) before twist allowance, so 14 ft wire is too short.",
    orderSkus: ["1613GV125", "1513GV125", "1612GV125", "1512GV125"],
    finderGauge: "13 ga, or 12 ga for extra-dense loads",
    finderLength: "15–16 ft single-loop",
    finderTies: "5–6 ties per bale, one direction only",
  },
  {
    manufacturer: "BACE",
    models: "V72 / V73HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "Up to 1,300 lbs",
    tieSlots: "5–6",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties",
    orderSkus: ["1413GV125"],
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-72 / VB-72HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "1,100 – 1,300 lbs",
    tieSlots: "5–6",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties",
    orderSkus: ["1413GV125"],
  },
];

export const OEM_HORIZONTAL: OemHorizontalRow[] = [
  {
    manufacturer: "Marathon",
    models: "Nexgen / TR-12 (TR-12W)",
    balerType: "Two-ram auto-tie",
    crossSection: '45" × 30" × 62" (typical 2R)',
    feedSystem: "Auto-tie stem / carrier",
    recommendedWire: "11 ga or 12 ga hi-tensile galvanized or black annealed stump/carrier wire (1,000–1,800 lb carrier)",
  },
  {
    manufacturer: "Marathon",
    models: "Galaxy 2R (2R-150 / 2R-310 / 2R-450)",
    balerType: "Two-ram auto-tie",
    crossSection: '45" × 31" × 62"',
    feedSystem: "Auto-tie stem / carrier",
    recommendedWire: "11 ga or 12 ga hi-tensile galvanized or black annealed stump/carrier wire (1,000–1,800 lb carrier)",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP-Auto-Tie / Horizontal Open-End Auto-Tie",
    balerType: "Horizontal auto-tie",
    crossSection: '42" × 30" × var. (or 45" × 30")',
    feedSystem: "Auto-tie box or carrier",
    recommendedWire: "11 ga or 12 ga black annealed box wire (100 lb) or stump/carrier wire",
  },
  {
    manufacturer: "Max-Pak",
    models: "HCE Series (HCE 3060×30-7 / -8)",
    balerType: "Horizontal closed-end (manual tie)",
    crossSection: '60" × 30" × 42"–48"',
    feedSystem: "Manual single-loop ties",
    recommendedWire: "14 ft × 12 ga or 13 ga galvanized single-loop bale ties (13–14 ft depending on bale height)",
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "HE-60 Series (HE-60 / HE-60-M)",
    balerType: "Horizontal closed-end / auto-tie",
    crossSection: '60" × 30" × 42"–48"',
    feedSystem: "Manual ties or auto-tie",
    recommendedWire: "Manual: 14 ft × 12–13 ga single-loop ties. Auto-tie: 11–12 ga box wire (100 lb) or carrier wire",
  },
];

export const OEM_SKU_MAP = [
  {
    category: "48×30 vertical baler",
    models: "Max-Pak MP48HD-10, MP48HD-15, MP4820-66-7",
    wireType: "Galvanized single-loop bale ties",
    gauge: "14 ga or 13 ga (standard / heavy OCC); 13 ga or 12 ga on MP4820-66-7 high-density",
    format: "13–14 ft bundles or full pallet",
    tiesPerBale: "4 ties (4–5 on MP4820-66-7), wrapped in one direction only",
  },
  {
    category: "60×30 vertical baler",
    models:
      "Marathon V-6030, Max-Pak MP60HD-10 / MP60HD-15 / MP6020-66-7 / MP6020-52-8, PTR 2300HD/3400HD, BACE V63/V63HD, Cram-A-Lot VB-60",
    wireType: "Galvanized single-loop bale ties",
    gauge: "14 ga or 13 ga (standard / heavy OCC); 13 ga or 12 ga on Max-Pak high-density MP6020 models",
    format: "14 ft bundles or full pallet",
    tiesPerBale: "4–5 ties (5 on Max-Pak MP6020), wrapped in one direction only",
  },
  {
    category: "72×30 vertical baler",
    models: "Marathon V-7230, Max-Pak MP7230, BACE V72/V73HD, Cram-A-Lot VB-72",
    wireType: "Galvanized single-loop bale ties",
    gauge: "13 ga or 14 ga on Max-Pak MP7230; 13 ga recommended for other wide bales",
    format: "14 ft bundles or full pallet",
    tiesPerBale: "5–6 ties, wrapped in one direction only",
  },
  {
    category: "72×42 extra-deep vertical baler",
    models: "Max-Pak MP7242",
    wireType: "Galvanized single-loop bale ties",
    gauge: "13 ga or 12 ga",
    format: "15–16 ft bundles or full pallet (14 ft is too short for the 42 in chamber)",
    tiesPerBale: "5–6 ties, wrapped in one direction only",
  },
  {
    category: "Horizontal closed-end (manual tie)",
    models: "Max-Pak HCE, Cram-A-Lot HE-60 manual",
    wireType: "Galvanized single-loop bale ties",
    gauge: "12 ga or 13 ga",
    format: "14 ft (verify bale height/girth)",
    tiesPerBale: "4–5 ties, wrapped in one direction only",
  },
  {
    category: "Horizontal auto-tie and two-ram",
    models: "Marathon Nexgen, Galaxy 2R, TR-12, Max-Pak Auto-Tie, Cram-A-Lot Auto-Tie",
    wireType: "Black annealed or hi-tensile galvanized auto-tie wire",
    gauge: "11 ga or 12 ga",
    format: "100 lb box wire or 1,000–1,800 lb stump/carrier spool",
    tiesPerBale: "Continuous auto-tie",
  },
] as const;

export const FINDER_BRANDS = ["Marathon", "Max-Pak", "BACE", "Cram-A-Lot", "PTR"] as const;

export const MAX_PAK_VERTICALS: OemVerticalRow[] = [
  ...OEM_48X30,
  ...OEM_60X30.filter((row) => row.manufacturer === "Max-Pak"),
  ...OEM_72X30.filter((row) => row.manufacturer === "Max-Pak"),
];

export function oemOrderHref(sku: string): string {
  return `/wire/order?sku=${sku}`;
}

export function formatOemMachineLine(row: OemVerticalRow): string | null {
  if (!row.horsepower && !row.ramForce) return null;
  return [row.horsepower, row.ramForce ? `${row.ramForce} ram force` : null].filter(Boolean).join(" · ");
}

export function formatOemVerticalLine(row: OemVerticalRow): string {
  const machine = formatOemMachineLine(row);
  const machinePart = machine ? `; ${machine}` : "";
  const skuPart = row.orderSkus?.length ? `; SKUs ${row.orderSkus.join(", ")}` : "";
  return `${row.manufacturer} ${row.models}: ${row.baleSize}; ${row.baleWeight}${machinePart}; ${row.tieSlots} ties per bale, one direction only; ${row.recommendedWire}${skuPart}`;
}
