export type OemSpecSource = "official-brochure" | "published-oem-spec" | "general-sizing";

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
  specSource: OemSpecSource;
  guidanceNote?: string;
};

export type OemHorizontalRow = {
  manufacturer: string;
  models: string;
  balerType: string;
  crossSection: string;
  feedSystem: string;
  recommendedWire: string;
  specSource: OemSpecSource;
  guidanceNote?: string;
};

export const GENERAL_SIZING_NOTE =
  "Wire length, gauge, and tie-count recommendations for this model are general sizing guidance based on published bale dimensions. Confirm against the baler manual or the label on the current bundle.";

export const BACE_V72HD_NOTE =
  "BACE does not publish a V72HD model. The published 72-inch BACE vertical is V73HD (72\" × 30\" × 48\").";

/** Max-Pak brochure lists bale size as depth × height × width. */
export const MAX_PAK_BALE_SIZE_NOTE =
  'Max-Pak lists bale size as depth × height × width. A 30" × 48" × 60" bale is 60" wide × 30" deep × 48" high; 48" and 72" Max-Pak verticals use the same depth × height pattern with a different width. MP7242 is 42" deep.';

const VERTICAL_TIE_RULE = "wrapped in one direction only";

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
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125", "BW-SL-13GV-13F-125", "BW-SL-14GV-13F-250"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC or mixed loads",
    finderLength: "13–14 ft single-loop",
    finderTies: "4 ties per bale, one direction only",
    specSource: "official-brochure",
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
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125", "BW-SL-13GV-13F-125", "BW-SL-14GV-13F-250"],
    finderGauge: "14 ga or 13 ga",
    finderLength: "13–14 ft single-loop",
    finderTies: "4 ties per bale, one direction only",
    specSource: "official-brochure",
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
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-12GV-14F-125", "BW-SL-13GV-13F-125", "BW-SL-12GV-13F-125"],
    finderGauge: "13 ga, or 12 ga for high-density loads and plastics",
    finderLength: "13–14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
    specSource: "official-brochure",
  },
];

export const OEM_60X30: OemVerticalRow[] = [
  {
    manufacturer: "Marathon",
    models: "V-6030 HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "Up to 1,100 lbs OCC",
    tieSlots: "5 (chain eject) or 6 (automatic eject)",
    ramForce: "62,200 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 14 ga galvanized single-loop bale ties per Marathon literature; 13 ga for heavy OCC. Ties wrap in one direction only.",
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC",
    finderLength: "14 ft single-loop",
    finderTies: "5–6 ties per bale, one direction only",
    specSource: "published-oem-spec",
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
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
    specSource: "official-brochure",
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
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "14 ga or 13 ga",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
    specSource: "official-brochure",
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
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-12GV-14F-125"],
    finderGauge: "13 ga or 12 ga",
    finderLength: "14 ft single-loop",
    finderTies: "5 ties per bale, one direction only",
    specSource: "official-brochure",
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
    orderSkus: ["BW-SL-12GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "12 ga or 13 ga for dense OCC, HDPE, shrink film, or non-ferrous",
    finderLength: "14 ft single-loop",
    finderTies: "5 ties per bale, one direction only",
    specSource: "official-brochure",
  },
  {
    manufacturer: "PTR",
    models: "2300HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "850 – 1,000 lbs OCC",
    tieSlots: "4–5",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 14 ga (standard OCC) or 13 ga (heavy OCC) galvanized single-loop bale ties, 4–5 single-direction ties",
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
    specSource: "published-oem-spec",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "PTR",
    models: "3400HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "1,000 – 1,300 lbs",
    tieSlots: "4–5",
    ramForce: "67,858 lbs working",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 13 ga galvanized single-loop bale ties (14 ga for lighter OCC), 4–5 single-direction ties",
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-14GV-14F-125"],
    finderGauge: "13 ga for heavy OCC; 14 ga for lighter OCC",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
    specSource: "published-oem-spec",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "PTR",
    models: "5000HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "1,100 – 1,400 lbs",
    tieSlots: "4–5",
    ramForce: "80,802 lbs working",
    horsepower: "20 hp",
    recommendedWire:
      "14 ft × 13 ga or 12 ga galvanized single-loop bale ties for heavy OCC, plastics, or foam, 4–5 single-direction ties",
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-12GV-14F-125"],
    finderGauge: "13 ga or 12 ga for heavy OCC, plastics, or foam",
    finderLength: "14 ft single-loop",
    finderTies: "4–5 ties per bale, one direction only",
    specSource: "published-oem-spec",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "BACE",
    models: "V63HD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "Up to 1,100 lbs OCC",
    tieSlots: "5",
    ramForce: "62,202 / 67,857 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 14 ga (standard OCC) or 13 ga (heavy OCC) galvanized single-loop bale ties, 5 single-direction ties",
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC",
    finderLength: "14 ft single-loop",
    finderTies: "5 ties per bale, one direction only",
    specSource: "published-oem-spec",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "BACE",
    models: "V63XHD",
    baleSize: '60" × 30" × 48"',
    baleWeight: "Up to 1,300 lbs OCC",
    tieSlots: "5",
    ramForce: "84,667 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 13 ga or 12 ga galvanized single-loop bale ties for heavy OCC, plastics, or foam, 5 single-direction ties",
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-12GV-14F-125"],
    finderGauge: "13 ga or 12 ga for heavy OCC, plastics, or foam",
    finderLength: "14 ft single-loop",
    finderTies: "5 ties per bale, one direction only",
    specSource: "published-oem-spec",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-60-B / VB-60-T / VB-60-H / VB-60-X",
    baleSize: '60" × 30" × 48"',
    baleWeight: "Up to 1,000 – 1,400 lbs OCC depending on model",
    tieSlots: "4 slots; OCC typically uses 3 ties, plastics 4",
    recommendedWire:
      "14 ft × 14 ga galvanized single-loop bale ties for standard OCC; 12 ga × 14 ft for plastics. Cram-A-Lot operator manuals list 14 ga × 14 ft ties for standard VB series. Ties wrap in one direction only.",
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-12GV-14F-125"],
    finderGauge: "14 ga for standard OCC; 12 ga for plastics",
    finderLength: "14 ft single-loop",
    finderTies: "3 ties for OCC or 4 ties for plastics, one direction only",
    specSource: "published-oem-spec",
    guidanceNote:
      "Bale size and OCC weight ranges come from Cram-A-Lot VB series literature. Tie-slot usage follows the VB operator manual. Confirm the exact model suffix on the machine.",
  },
];

export const OEM_72X30: OemVerticalRow[] = [
  {
    manufacturer: "Marathon",
    models: "V-7230 HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "Up to 1,400 lbs OCC",
    tieSlots: "5–6",
    ramForce: "62,200 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 14 ga galvanized single-loop bale ties per Marathon literature; 13 ga for heavy OCC. Ties wrap in one direction only.",
    orderSkus: ["BW-SL-14GV-14F-125", "BW-SL-13GV-14F-125"],
    finderGauge: "14 ga for standard OCC; 13 ga for heavy OCC",
    finderLength: "14 ft single-loop",
    finderTies: "5–6 ties per bale, one direction only",
    specSource: "published-oem-spec",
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
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-14GV-14F-125"],
    finderGauge: "13 ga or 14 ga",
    finderLength: "14 ft single-loop",
    finderTies: "5–6 ties per bale, one direction only",
    specSource: "official-brochure",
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
    orderSkus: ["BW-SL-13GV-16F-125", "BW-SL-13GV-15F-125", "BW-SL-12GV-16F-125", "BW-SL-12GV-15F-125"],
    finderGauge: "13 ga, or 12 ga for extra-dense loads",
    finderLength: "15–16 ft single-loop",
    finderTies: "5–6 ties per bale, one direction only",
    specSource: "official-brochure",
  },
  {
    manufacturer: "BACE",
    models: "V73HD",
    baleSize: '72" × 30" × 48"',
    baleWeight: "Up to 1,300 lbs OCC",
    tieSlots: "7",
    ramForce: "62,203 lbs",
    horsepower: "10 hp",
    recommendedWire:
      "14 ft × 13 ga or 14 ga galvanized single-loop bale ties. BACE lists 7 tie slots on V73HD; wrap every strand in one direction only.",
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-14GV-14F-125"],
    finderGauge: "13 ga for heavy OCC; 14 ga for standard OCC",
    finderLength: "14 ft single-loop",
    finderTies: "Use the V73HD tie slots, one direction only",
    specSource: "published-oem-spec",
    guidanceNote: `${GENERAL_SIZING_NOTE} ${BACE_V72HD_NOTE}`,
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-72-B / VB-72-T / VB-72-H / VB-72-X",
    baleSize: '72" × 30" × 48"',
    baleWeight: "Up to 1,200 – 1,600 lbs OCC depending on model",
    tieSlots: "5 slots; OCC typically uses 4 ties, plastics 5",
    recommendedWire:
      "14 ft × 13 ga or 14 ga galvanized single-loop bale ties; 12 ga for plastics. Standard VB-72 chambers use 14 ft ties. Ties wrap in one direction only.",
    orderSkus: ["BW-SL-13GV-14F-125", "BW-SL-14GV-14F-125", "BW-SL-12GV-14F-125"],
    finderGauge: "13 ga or 14 ga for OCC; 12 ga for plastics",
    finderLength: "14 ft single-loop",
    finderTies: "4 ties for OCC or 5 ties for plastics, one direction only",
    specSource: "published-oem-spec",
    guidanceNote:
      "Bale size and OCC weight ranges come from Cram-A-Lot VB series literature. Tie-slot usage follows the VB operator manual.",
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "VB-72-H-DC (extra-deep)",
    baleSize: '72" × 42" × 51.5"',
    baleWeight: "Up to 1,700 lbs OCC",
    tieSlots: "5",
    ramForce: "92,450 lbs",
    horsepower: "15 hp",
    recommendedWire:
      "Deep-chamber VB ties are longer than 14 ft. Cram-A-Lot parts literature lists 12 ga × 18 ft ties for VB deep-chamber balers. Confirm length on the current bundle; 14 ft wire is too short for a 42 in chamber. Ties wrap in one direction only.",
    orderSkus: ["BW-SL-12GV-18F-125"],
    finderGauge: "12 ga typical for deep-chamber VB literature; confirm the current bundle",
    finderLength: "18 ft single-loop per Cram-A-Lot deep-chamber parts list",
    finderTies: "Use the chamber tie slots, one direction only",
    specSource: "published-oem-spec",
    guidanceNote:
      "Published VB-72-H-DC bale size is 72 × 42 × 51.5 in. Bandit's general 72×42 rule of 15–16 ft is a measuring-formula starting point; Cram-A-Lot deep-chamber parts list 18 ft ties.",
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
    specSource: "general-sizing",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "Marathon",
    models: "Galaxy 2R (2R-150 / 2R-310 / 2R-450)",
    balerType: "Two-ram auto-tie",
    crossSection: '45" × 31" × 62"',
    feedSystem: "Auto-tie stem / carrier",
    recommendedWire: "11 ga or 12 ga hi-tensile galvanized or black annealed stump/carrier wire (1,000–1,800 lb carrier)",
    specSource: "general-sizing",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "Max-Pak",
    models: "MP-Auto-Tie / Horizontal Open-End Auto-Tie",
    balerType: "Horizontal auto-tie",
    crossSection: '42" × 30" × var. (or 45" × 30")',
    feedSystem: "Auto-tie box or carrier",
    recommendedWire: "11 ga or 12 ga black annealed box wire (100 lb) or stump/carrier wire",
    specSource: "general-sizing",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "Max-Pak",
    models: "HCE Series (HCE 3060×30-7 / -8)",
    balerType: "Horizontal closed-end (manual tie)",
    crossSection: '60" × 30" × 42"–48"',
    feedSystem: "Manual single-loop ties",
    recommendedWire: "14 ft × 12 ga or 13 ga galvanized single-loop bale ties (13–14 ft depending on bale height)",
    specSource: "general-sizing",
    guidanceNote: GENERAL_SIZING_NOTE,
  },
  {
    manufacturer: "Cram-A-Lot",
    models: "HE-60 / HE-60-M",
    balerType: "Horizontal closed-end / auto-tie",
    crossSection: '60" × 48" × 30"',
    feedSystem: "Manual ties or auto-tie",
    recommendedWire:
      "Manual: measure finished bale girth and confirm length; 12–13 ga single-loop is typical. Auto-tie: 11–12 ga box wire (100 lb) or carrier wire. Fast quote required.",
    specSource: "published-oem-spec",
    guidanceNote:
      "Cram-A-Lot HE-60 literature lists a 60 × 48 × 30 in bale and up to 1,300 lbs OCC. Wire length for manual tying is general sizing guidance until the finished bale is measured.",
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
      "Marathon V-6030 HD, Max-Pak MP60HD-10 / MP60HD-15 / MP6020-66-7 / MP6020-52-8, PTR 2300HD / 3400HD / 5000HD, BACE V63HD / V63XHD, Cram-A-Lot VB-60 series",
    wireType: "Galvanized single-loop bale ties",
    gauge: "14 ga or 13 ga (standard / heavy OCC); 13 ga or 12 ga on high-density models, plastics, or foam",
    format: "14 ft bundles or full pallet",
    tiesPerBale: "Use every tie slot; typically 4–6 ties on 60 in OCC verticals, wrapped in one direction only. Follow OEM slot counts when published.",
  },
  {
    category: "72×30 vertical baler",
    models: "Marathon V-7230 HD, Max-Pak MP7230, BACE V73HD, Cram-A-Lot VB-72 series",
    wireType: "Galvanized single-loop bale ties",
    gauge: "13 ga or 14 ga; 12 ga for plastics",
    format: "14 ft bundles or full pallet",
    tiesPerBale: "Typically 5–6 ties on wide verticals, wrapped in one direction only. Follow OEM slot counts when published.",
  },
  {
    category: "72×42 extra-deep vertical baler",
    models: "Max-Pak MP7242, Cram-A-Lot VB-72-H-DC",
    wireType: "Galvanized single-loop bale ties",
    gauge: "13 ga or 12 ga",
    format: "15–16 ft general sizing for 72×42 chambers; Cram-A-Lot deep-chamber parts list 18 ft ties. 14 ft is too short.",
    tiesPerBale: "5–6 ties, wrapped in one direction only",
  },
  {
    category: "Horizontal closed-end (manual tie)",
    models: "Max-Pak HCE, Cram-A-Lot HE-60 manual",
    wireType: "Galvanized single-loop bale ties",
    gauge: "12 ga or 13 ga",
    format: "Measure finished bale girth; fast quote available",
    tiesPerBale: "4–5 ties, wrapped in one direction only",
  },
  {
    category: "Horizontal auto-tie",
    models: "Max-Pak Auto-Tie, Cram-A-Lot Auto-Tie",
    wireType: "Black annealed box wire or stump/stem/carrier wire",
    gauge: "10–12 ga",
    format: "50 lb or 100 lb box wire carton, or ~1,800 lb stump/carrier spool",
    tiesPerBale: "Continuous auto-tie",
  },
  {
    category: "Two-ram auto-tie",
    models: "Marathon Nexgen, Galaxy 2R, TR-12, Harris Two-Ram, Bollegraaf HBC Two-Ram",
    wireType: "Stand / carrier / stump wire, not 100 lb box wire",
    gauge: "11–12 ga hi-tensile galvanized or 10–11 ga black annealed",
    format: "About 1,800 lb stand/carrier/stump spools, by fast quote",
    tiesPerBale: "Continuous auto-tie",
  },
] as const;

export const FINDER_BRANDS = ["Marathon", "Max-Pak", "BACE", "Cram-A-Lot", "PTR"] as const;

export const MAX_PAK_VERTICALS: OemVerticalRow[] = [
  ...OEM_48X30,
  ...OEM_60X30.filter((row) => row.manufacturer === "Max-Pak"),
  ...OEM_72X30.filter((row) => row.manufacturer === "Max-Pak"),
];

export const MARATHON_VERTICALS: OemVerticalRow[] = [
  ...OEM_60X30.filter((row) => row.manufacturer === "Marathon"),
  ...OEM_72X30.filter((row) => row.manufacturer === "Marathon"),
];

export const BACE_VERTICALS: OemVerticalRow[] = [
  ...OEM_60X30.filter((row) => row.manufacturer === "BACE"),
  ...OEM_72X30.filter((row) => row.manufacturer === "BACE"),
];

export const CRAM_A_LOT_VERTICALS: OemVerticalRow[] = [
  ...OEM_60X30.filter((row) => row.manufacturer === "Cram-A-Lot"),
  ...OEM_72X30.filter((row) => row.manufacturer === "Cram-A-Lot"),
];

export const PTR_VERTICALS: OemVerticalRow[] = OEM_60X30.filter((row) => row.manufacturer === "PTR");

export const ALL_OEM_VERTICALS: OemVerticalRow[] = [...OEM_48X30, ...OEM_60X30, ...OEM_72X30];

export function oemOrderHref(sku: string): string {
  return `/wire/order?sku=${sku}`;
}

export function specSourceLabel(source: OemSpecSource): string {
  if (source === "official-brochure") return "Official OEM brochure";
  if (source === "published-oem-spec") return "Published OEM specification";
  return "General sizing guidance";
}

export function formatOemMachineLine(row: OemVerticalRow): string | null {
  if (!row.horsepower && !row.ramForce) return null;
  return [row.horsepower, row.ramForce ? `${row.ramForce} ram force` : null].filter(Boolean).join(" · ");
}

export function formatOemVerticalLine(row: OemVerticalRow): string {
  const machine = formatOemMachineLine(row);
  const machinePart = machine ? `; ${machine}` : "";
  const skuPart = row.orderSkus?.length ? `; SKUs ${row.orderSkus.join(", ")}` : "";
  const sourcePart = `; ${specSourceLabel(row.specSource)}`;
  const notePart = row.guidanceNote ? `; ${row.guidanceNote}` : "";
  return `${row.manufacturer} ${row.models}: ${row.baleSize}; ${row.baleWeight}${machinePart}; ${row.tieSlots} ties per bale, ${VERTICAL_TIE_RULE}; ${row.recommendedWire}${skuPart}${sourcePart}${notePart}`;
}
