export type OemVerticalRow = {
  manufacturer: string;
  models: string;
  baleSize: string;
  baleWeight: string;
  tieSlots: string;
  recommendedWire: string;
};

export type OemHorizontalRow = {
  manufacturer: string;
  models: string;
  balerType: string;
  crossSection: string;
  feedSystem: string;
  recommendedWire: string;
};

export const OEM_60X30: OemVerticalRow[] = [
  {
    manufacturer: "Marathon",
    models: "V-6030 / V-6030HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "900 – 1,100+ lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP60 / MP60HD (MP60HD-10 / MP60HD-15)",
    baleSize: '60" × 30" × 48"',
    baleWeight: "950 – 1,200 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
  },
  {
    manufacturer: "PTR",
    models: "2300HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "Up to 1,100 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
  },
  {
    manufacturer: "PTR",
    models: "3400HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "1,000 – 1,300 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties (14 ga for lighter OCC)",
  },
  {
    manufacturer: "BACE",
    models: "V63 / V63HD (V63-865)",
    baleSize: '60" × 30" × 48"',
    baleWeight: "1,000 – 1,200 lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-60 / VB-60HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "900 – 1,100+ lbs",
    tieSlots: "4–5",
    recommendedWire: "14 ft × 13 ga or 14 ga galvanized single-loop bale ties",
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
  },
  {
    manufacturer: "Max-Pak",
    models: "MP72 / MP7230",
    baleSize: '72" × 30" × 48"',
    baleWeight: "1,100 – 1,300 lbs",
    tieSlots: "5–6",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties",
  },
  {
    manufacturer: "Max-Pak",
    models: "MP7242 (extra-deep)",
    baleSize: '72" × 42" × 48"',
    baleWeight: "1,300 – 1,600 lbs",
    tieSlots: "5–6",
    recommendedWire: "16 ft × 13 ga (or 12 ga) galvanized single-loop bale ties",
  },
  {
    manufacturer: "BACE",
    models: "V72 / V73HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "Up to 1,300 lbs",
    tieSlots: "5–6",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties",
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-72 / VB-72HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "1,100 – 1,300 lbs",
    tieSlots: "5–6",
    recommendedWire: "14 ft × 13 ga galvanized single-loop bale ties",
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
    category: "60×30 vertical baler",
    models: "Marathon V-6030, Max-Pak MP60HD, PTR 2300HD/3400HD, BACE V63/V63HD, Cram-A-Lot VB-60",
    wireType: "Galvanized single-loop bale ties",
    gauge: "13 ga (heavy OCC / plastics) or 14 ga (standard OCC)",
    format: "14 ft bundles or full pallet",
    tiesPerBale: "4–5 ties, wrapped in one direction only",
  },
  {
    category: "72×30 vertical baler",
    models: "Marathon V-7230, Max-Pak MP72, BACE V72/V73HD, Cram-A-Lot VB-72",
    wireType: "Galvanized single-loop bale ties",
    gauge: "13 ga recommended for wide bales",
    format: "14 ft bundles or full pallet",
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
