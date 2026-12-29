export const SEO_CONTENT_DATE = "2026-12-28";

export type SeoPageKind =
  | "baler-brand"
  | "gauge-hub"
  | "industry-hub"
  | "industry"
  | "guide"
  | "tool"
  | "delivery";

export type SeoFaq = { q: string; a: string };

export type SeoPage = {
  path: string;
  title: string;
  description: string;
  h1: string;
  directAnswer: string;
  kind: SeoPageKind;
  lastModified: string;
  changeFrequency: "weekly" | "monthly";
  priority: number;
  faqs: SeoFaq[];
  related: { href: string; label: string }[];
};

const DATE = SEO_CONTENT_DATE;

export const BALER_BRANDS = [
  {
    slug: "max-pak",
    manufacturer: "Max-Pak",
    path: "/balers/max-pak",
  },
  {
    slug: "marathon",
    manufacturer: "Marathon",
    path: "/balers/marathon",
  },
  {
    slug: "ptr",
    manufacturer: "PTR",
    path: "/balers/ptr",
  },
  {
    slug: "cram-a-lot",
    manufacturer: "Cram-A-Lot",
    path: "/balers/cram-a-lot",
  },
  {
    slug: "bace",
    manufacturer: "BACE",
    path: "/balers/bace",
  },
] as const;

export type BalerBrandSlug = (typeof BALER_BRANDS)[number]["slug"];

export const INDUSTRY_PAGES = [
  {
    slug: "grocery-retail",
    path: "/industries/grocery-retail",
    name: "Grocery and retail",
  },
  {
    slug: "distribution-centers",
    path: "/industries/distribution-centers",
    name: "Distribution centers",
  },
  {
    slug: "material-recovery-facilities",
    path: "/industries/material-recovery-facilities",
    name: "Material recovery facilities",
  },
  {
    slug: "corrugated-box-plants",
    path: "/industries/corrugated-box-plants",
    name: "Corrugated box plants",
  },
  {
    slug: "scrap-and-plastics",
    path: "/industries/scrap-and-plastics",
    name: "Scrap and plastics",
  },
] as const;

export type IndustrySlug = (typeof INDUSTRY_PAGES)[number]["slug"];

const BRAND_FAQS: Record<BalerBrandSlug, SeoFaq[]> = {
  "max-pak": [
    {
      q: "What wire fits a Max-Pak 48 in vertical baler?",
      a: "Max-Pak MP48HD-10, MP48HD-15, and MP4820-66-7 make a 30 × 48 × 48 in bale. 13–14 ft galvanized single-loop ties are typical, usually 4 ties per bale (4–5 on the high-density MP4820-66-7), wrapped in one direction only.",
    },
    {
      q: "Why does Max-Pak list bale size as 30 × 48 × 60?",
      a: 'Max-Pak lists bale size as depth × height × width. A 30" × 48" × 60" bale is 60" wide × 30" deep × 48" high. Tie length follows height and depth, so standard 60 in Max-Pak verticals typically still use 14 ft ties.',
    },
    {
      q: "What wire does a Max-Pak MP7242 need?",
      a: "MP7242 is a 42 in deep chamber. Bale circumference is about 180 in before twist allowance, so 14 ft wire is too short. 15–16 ft × 13 ga or 12 ga single-loop ties are the typical starting point.",
    },
  ],
  marathon: [
    {
      q: "What wire does a Marathon V-6030 HD use?",
      a: "Marathon literature lists 14 ft × 14 ga galvanized single-loop ties for V-6030 HD, with 13 ga for heavy OCC. Use 5 ties on chain-eject machines or 6 on automatic-eject machines, wrapped in one direction only.",
    },
    {
      q: "What wire does a Marathon two-ram baler use?",
      a: "Marathon Nexgen, Galaxy 2R, and TR-12 two-ram auto-tie balers use 11 ga or 12 ga hi-tensile galvanized or black annealed stand / carrier / stump wire, not box wire cartons. Black annealed 10 ga and 11 ga stems have published spool pricing. Galvanized high-tensile spools are quote on request.",
    },
  ],
  ptr: [
    {
      q: "What wire fits a PTR 2300HD, 3400HD, or 5000HD?",
      a: "All three make a 60 × 30 × 48 in bale. Typical wrap is 14 ft single-loop ties, 4–5 ties per bale, in one direction only. Use 14 ga for standard OCC and 13 ga or 12 ga for heavy OCC, plastics, or foam. Those recommendations are general sizing guidance from the published bale size.",
    },
  ],
  "cram-a-lot": [
    {
      q: "What wire fits a Cram-A-Lot VB-60 or VB-72?",
      a: "VB-60 series balers make a 60 × 30 × 48 in bale and typically use 14 ft ties. VB-72 series balers make a 72 × 30 × 48 in bale and typically use 14 ft ties. OCC often uses fewer ties than plastics; follow the VB operator manual slot counts.",
    },
    {
      q: "What wire does a Cram-A-Lot VB-72-H-DC need?",
      a: "VB-72-H-DC is a 42 in deep chamber. Cram-A-Lot parts literature lists 12 ga × 18 ft ties for VB deep-chamber balers. 14 ft wire is too short. Confirm length on the current bundle.",
    },
  ],
  bace: [
    {
      q: "What wire fits a BACE V63HD, V63XHD, or V73HD?",
      a: "V63HD and V63XHD make a 60 × 30 × 48 in bale and typically use 14 ft single-loop ties. V63HD lists 5 tie slots and up to 1,100 lbs OCC; V63XHD lists 5 tie slots and up to 1,300 lbs OCC. The published 72 in BACE vertical is V73HD, not V72HD.",
    },
    {
      q: "Does BACE publish a V72HD model?",
      a: 'BACE does not publish a V72HD model. The published 72-inch BACE vertical is V73HD (72" × 30" × 48").',
    },
  ],
};

function brandPage(slug: BalerBrandSlug, manufacturer: string, path: string, answer: string): SeoPage {
  return {
    path,
    title: `${manufacturer} Baler Wire Compatibility`,
    description: `Match galvanized single-loop bale ties and auto-tie wire to ${manufacturer} balers. Bandit Wire is not affiliated with ${manufacturer}.`,
    h1: `${manufacturer} baler wire compatibility`,
    directAnswer: answer,
    kind: "baler-brand",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.8,
    faqs: BRAND_FAQS[slug],
    related: [
      { href: "/resources/oem-baler-compatibility", label: "All OEM compatibility tables" },
      { href: "/wire/by-baler", label: "Wire by baler size" },
      { href: "/wire/find-my-wire", label: "Find My Wire" },
      { href: "/quote", label: "Request a freight-included quote" },
    ],
  };
}

export const SEO_PAGES: SeoPage[] = [
  brandPage(
    "max-pak",
    "Max-Pak",
    "/balers/max-pak",
    "Max-Pak 48 in verticals typically use 13–14 ft galvanized single-loop ties. Standard 60 in and 72 in Max-Pak verticals typically use 14 ft ties. Extra-deep MP7242 chambers need 15–16 ft ties. Bandit Wire is not affiliated with Max-Pak."
  ),
  brandPage(
    "marathon",
    "Marathon",
    "/balers/marathon",
    "Marathon V-6030 HD and V-7230 HD verticals typically use 14 ft galvanized single-loop ties, 14 ga for standard OCC and 13 ga for heavy OCC. Marathon two-ram auto-tie balers use 11–12 ga stand / carrier / stump wire. Bandit Wire is not affiliated with Marathon."
  ),
  brandPage(
    "ptr",
    "PTR",
    "/balers/ptr",
    "PTR 2300HD, 3400HD, and 5000HD make a 60 × 30 × 48 in bale and typically use 14 ft single-loop ties, 4–5 ties per bale, wrapped in one direction only. Bandit Wire is not affiliated with PTR."
  ),
  brandPage(
    "cram-a-lot",
    "Cram-A-Lot",
    "/balers/cram-a-lot",
    "Cram-A-Lot VB-60 and standard VB-72 verticals typically use 14 ft single-loop ties. VB-72-H-DC deep-chamber parts literature lists 18 ft ties. Bandit Wire is not affiliated with Cram-A-Lot."
  ),
  brandPage(
    "bace",
    "BACE",
    "/balers/bace",
    "BACE V63HD and V63XHD typically use 14 ft single-loop ties on a 60 × 30 × 48 in bale. The published 72 in model is V73HD, not V72HD. Bandit Wire is not affiliated with BACE."
  ),
  {
    path: "/wire/gauge/11-gauge",
    title: "11 Gauge Baling Wire — Diameter, Typical Strength, and SKUs",
    description: "11 ga steel wire is 0.1205 in. See typical break-strength ranges, catalog lengths, bundle yield, weights, and matching Bandit Wire SKUs.",
    h1: "11 gauge baling wire",
    directAnswer:
      "11 gauge steel baling wire is 0.1205 in in diameter. Typical published galvanized single-loop break-strength ranges are about 850–1,050 lb. Bandit Wire lists 11 ga single-loop SKUs from 10 ft to 22 ft. Treat strength numbers as typical industry ranges, not mill certificates.",
    kind: "gauge-hub",
    lastModified: DATE,
    changeFrequency: "weekly",
    priority: 0.8,
    faqs: [
      { q: "Is 11 gauge thicker than 12 gauge?", a: "Yes. Lower gauge numbers mean thicker wire. 11 ga is 0.1205 in; 12 ga is 0.1055 in." },
      { q: "When should I use 11 gauge bale ties?", a: "Use 11 ga when the baler manual or current bundle specifies it, or when a heavier tie is required. Most standard OCC verticals run 13–14 ga. Confirm before substituting." },
    ],
    related: [
      { href: "/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire", label: "Compare 11 vs 12 vs 13 vs 14 ga" },
      { href: "/resources/wire-gauge-chart", label: "Full gauge chart" },
      { href: "/wire/order?gauge=11", label: "Shop 11 ga ties" },
    ],
  },
  {
    path: "/wire/gauge/12-gauge",
    title: "12 Gauge Baling Wire — Diameter, Typical Strength, and SKUs",
    description: "12 ga steel wire is 0.1055 in. See typical break-strength ranges, catalog lengths, bundle yield, weights, and matching Bandit Wire SKUs.",
    h1: "12 gauge baling wire",
    directAnswer:
      "12 gauge steel baling wire is 0.1055 in in diameter. Typical published galvanized single-loop break-strength ranges are about 600–800 lb. Bandit Wire lists 12 ga single-loop SKUs from 10 ft to 22 ft, including 18 ft ties used on some deep-chamber balers. Treat strength numbers as typical industry ranges, not mill certificates.",
    kind: "gauge-hub",
    lastModified: DATE,
    changeFrequency: "weekly",
    priority: 0.8,
    faqs: [
      { q: "When is 12 gauge used on vertical balers?", a: "12 ga is typical for high-density OCC, plastics, foam, and some high-ram or extra-deep chambers. Confirm against the baler manual or current bundle label." },
      { q: "Does Bandit Wire sell 12 ga stump wire?", a: "Yes. Two-ram and some auto-tie balers use 12 ga hi-tensile stump / carrier spools by fast quote. Single-loop 12 ga ties are catalog SKUs sold by the bundle or pallet." },
    ],
    related: [
      { href: "/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire", label: "Compare 11 vs 12 vs 13 vs 14 ga" },
      { href: "/resources/baling-wire-for-plastic-bales", label: "Wire for plastic bales" },
      { href: "/wire/order?gauge=12", label: "Shop 12 ga ties" },
    ],
  },
  {
    path: "/wire/gauge/13-gauge",
    title: "13 Gauge Baling Wire — Diameter, Typical Strength, and SKUs",
    description: "13 ga steel wire is 0.0915 in. See typical break-strength ranges, catalog lengths, bundle yield, weights, and matching Bandit Wire SKUs.",
    h1: "13 gauge baling wire",
    directAnswer:
      "13 gauge steel baling wire is 0.0915 in in diameter. Typical published galvanized single-loop break-strength ranges are about 450–600 lb. Bandit Wire lists 13 ga single-loop SKUs from 10 ft to 21 ft, in 125-tie and 250-tie bundles. 13 ga is the usual step up from 14 ga for heavy OCC.",
    kind: "gauge-hub",
    lastModified: DATE,
    changeFrequency: "weekly",
    priority: 0.8,
    faqs: [
      { q: "What is the difference between 13 gauge and 14 gauge bale ties?", a: "13 ga is thicker than 14 ga. Diameter is 0.0915 in for 13 ga and 0.0800 in for 14 ga. 14 ga is typical for standard OCC; 13 ga is typical for heavy OCC." },
      { q: "What length 13 ga ties fit a 60×30 baler?", a: "A standard 60 × 30 × 48 in vertical bale typically uses 14 ft ties. Extra-deep 72×42 chambers typically need 15–16 ft ties." },
    ],
    related: [
      { href: "/wire/gauge/14-gauge", label: "14 gauge hub" },
      { href: "/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire", label: "Compare primary gauges" },
      { href: "/wire/order?gauge=13", label: "Shop 13 ga ties" },
    ],
  },
  {
    path: "/wire/gauge/14-gauge",
    title: "14 Gauge Baling Wire — Diameter, Typical Strength, and SKUs",
    description: "14 ga steel wire is 0.0800 in. See typical break-strength ranges, catalog lengths, bundle yield, weights, and matching Bandit Wire SKUs.",
    h1: "14 gauge baling wire",
    directAnswer:
      "14 gauge steel baling wire is 0.0800 in in diameter. Typical published galvanized single-loop break-strength ranges are about 300–450 lb. Bandit Wire lists 14 ga single-loop SKUs from 7 ft to 18 ft. 14 ga is typical for standard OCC on many vertical balers.",
    kind: "gauge-hub",
    lastModified: DATE,
    changeFrequency: "weekly",
    priority: 0.8,
    faqs: [
      { q: "Is 14 gauge strong enough for cardboard?", a: "14 ga is typical for standard OCC on many 48 in, 60 in, and 72 in vertical balers. If ties snap or bales loosen, step to 13 ga and confirm with the baler manual." },
      { q: "How many 14 ft × 14 ga ties come in a bundle?", a: "Bandit Wire catalog rows list ties per bundle on each SKU. Common 14 ft × 14 ga counts include 125 and 250 ties per bundle, depending on the SKU." },
    ],
    related: [
      { href: "/wire/gauge/13-gauge", label: "13 gauge hub" },
      { href: "/wire/by-baler/60x30", label: "60×30 baler wire" },
      { href: "/wire/order?gauge=14", label: "Shop 14 ga ties" },
    ],
  },
  {
    path: "/industries",
    title: "Baling Wire by Industry — Grocery, DC, MRF, Box Plants, Scrap",
    description: "Match bale ties, box wire, and stump wire to grocery, distribution, MRF, corrugated box plant, and scrap or plastics operations.",
    h1: "Baling wire by industry",
    directAnswer:
      "Grocery and retail sites usually run vertical balers with 13–14 ga single-loop ties. Distribution centers often add 60 in or 72 in verticals or horizontal auto-tie. MRFs and two-ram lines use stand / carrier / stump wire. Box plants and plastics operations more often need 12–13 ga ties or quoted auto-tie wire.",
    kind: "industry-hub",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Which Bandit Wire products fit grocery back rooms?", a: "Most grocery and retail cardboard programs use galvanized single-loop ties on a vertical baler, often 14 ft × 14 ga for standard OCC. Confirm length from bale height and depth." },
      { q: "Do MRFs buy the same wire as retail stores?", a: "Not always. High-volume MRFs often run horizontal or two-ram balers that need 50 lb or 100 lb box wire cartons or 1,800 lb stump / carrier spools, ordered separately from single-loop bundles." },
    ],
    related: INDUSTRY_PAGES.map((page) => ({ href: page.path, label: page.name })),
  },
  {
    path: "/industries/grocery-retail",
    title: "Baling Wire for Grocery and Retail Cardboard",
    description: "Single-loop bale ties for grocery and retail vertical balers: typical 14 ft length, 13–14 ga OCC guidance, bundle minimums, and receiving notes.",
    h1: "Baling wire for grocery and retail",
    directAnswer:
      "Grocery and retail stores usually bale OCC on a vertical baler with galvanized single-loop ties. Standard 60 × 30 bales typically use 14 ft ties, often 14 ga for standard cardboard and 13 ga for heavy or wet OCC. Ties wrap in one direction only. Bandit Wire sells those ties by the bundle with a 5-bundle minimum, or by the full pallet.",
    kind: "industry",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "What wire do grocery balers use?", a: "Most grocery vertical balers use galvanized single-loop bale ties. Match length to the finished bale and gauge to the load. Confirm with the current bundle label." },
      { q: "Can a store without a dock receive a pallet?", a: "If there is no dock-high door or forklift, a liftgate is usually required. Standard LTL liftgates commonly max out around 2,500 lb, so many dock-less stores should order bundles or split the pallet." },
    ],
    related: [
      { href: "/wire/by-baler/60x30", label: "60×30 vertical wire" },
      { href: "/delivery", label: "Nationwide delivery" },
      { href: "/industries", label: "All industries" },
    ],
  },
  {
    path: "/industries/distribution-centers",
    title: "Baling Wire for Distribution Centers",
    description: "Wire selection for DC cardboard programs: 60×30 and 72×30 verticals, horizontal auto-tie, pallet receiving, and recurring delivery.",
    h1: "Baling wire for distribution centers",
    directAnswer:
      "Distribution centers usually generate high OCC volume. Vertical 60×30 and 72×30 balers typically use 14 ft single-loop ties, 5–6 ties on many wide machines, wrapped in one direction only. High-volume DCs may run horizontal auto-tie balers that need box wire or stump / carrier wire by quote. Recurring delivery can run bi-weekly, monthly, quarterly, or custom.",
    kind: "industry",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Should a DC buy bundles or full pallets?", a: "Full-pallet pricing applies when quantity reaches that SKU's bundles per gaylord. High-volume DCs often quote full pallets; smaller sites start at the 5-bundle minimum." },
      { q: "How does recurring wire delivery work?", a: "Choose a cadence on a freight-included quote. Bandit Wire emails 1 week before every shipment so the buyer can postpone or skip with one click." },
    ],
    related: [
      { href: "/wire/by-baler/72x30", label: "72×30 vertical wire" },
      { href: "/resources/reorder-and-auto-delivery", label: "Reorder and auto-delivery" },
      { href: "/delivery", label: "Nationwide delivery" },
    ],
  },
  {
    path: "/industries/material-recovery-facilities",
    title: "Baling Wire for Material Recovery Facilities",
    description: "MRF wire guidance for two-ram and horizontal balers: stump / carrier wire, box wire, and when single-loop ties still apply.",
    h1: "Baling wire for material recovery facilities",
    directAnswer:
      "Material recovery facilities often run horizontal or two-ram balers. Two-ram machines use stand / carrier / stump wire, typically 11–12 ga hi-tensile galvanized or 10–11 ga black annealed, about 1,800 lb, not 100 lb box wire. Single-ram auto-tie lines may use 100 lb box wire. Manual-tie verticals at the same site still use single-loop ties.",
    kind: "industry",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "What wire does a two-ram MRF baler use?", a: "Two-ram auto-tie balers use stand, carrier, or stump wire: 11–12 ga hi-tensile galvanized or 10–11 ga black annealed, about 1,800 lb. Request a fast quote with the baler make and model." },
      { q: "Can one MRF order both ties and stump wire?", a: "Yes. Catalog single-loop SKUs and quoted stump or box wire can go on the same freight-included quote request." },
    ],
    related: [
      { href: "/wire/stump", label: "Stump / auto-tie wire" },
      { href: "/resources/bale-ties-vs-box-wire-vs-stump-wire", label: "Ties vs box vs stump" },
      { href: "/balers/marathon", label: "Marathon compatibility" },
    ],
  },
  {
    path: "/industries/corrugated-box-plants",
    title: "Baling Wire for Corrugated Box Plants",
    description: "Box-plant OCC and converting scrap: denser bales, 12–13 ga ties, extra-deep chambers, and pallet freight.",
    h1: "Baling wire for corrugated box plants",
    directAnswer:
      "Corrugated box plants often produce dense OCC and converting scrap. High-density verticals and extra-deep chambers more often need 13 ga or 12 ga single-loop ties. Standard 60×30 and 72×30 bales still typically use 14 ft ties; 42 in deep chambers need longer ties. Confirm gauge against the baler manual because box-plant bales can exceed retail OCC density.",
    kind: "industry",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Why do box plants step up from 14 ga?", a: "Denser OCC and higher ram force raise tie load. 13 ga or 12 ga is typical when 14 ga stretches or breaks. Strength ranges vary by maker, so treat published numbers as typical." },
      { q: "What length fits an extra-deep box-plant baler?", a: "Measure the finished bale. Extra-deep 72×42 chambers typically need 15–16 ft ties; some OEM deep-chamber parts lists specify 18 ft. 14 ft is too short for those chambers." },
    ],
    related: [
      { href: "/wire/gauge/12-gauge", label: "12 gauge hub" },
      { href: "/wire/gauge/13-gauge", label: "13 gauge hub" },
      { href: "/resources/how-to-measure-baling-wire", label: "How to measure ties" },
    ],
  },
  {
    path: "/industries/scrap-and-plastics",
    title: "Baling Wire for Scrap Yards and Plastics",
    description: "Wire for plastics, foam, and scrap bales: 12–13 ga single-loop ties, hi-tensile stump wire, and measuring guidance.",
    h1: "Baling wire for scrap and plastics",
    directAnswer:
      "Plastics, foam, and mixed scrap usually need thicker wire than standard OCC. Vertical plastic bales often use 13 ga or 12 ga galvanized single-loop ties. Two-ram scrap balers use 11–12 ga hi-tensile or 10–11 ga black annealed stump / carrier wire. Measure the finished bale before ordering length, because plastic bales can rebound.",
    kind: "industry",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "What gauge is used for plastic bales?", a: "13 ga or 12 ga is typical for plastics, foam, or high-density loads on vertical balers. Follow the baler manual if it specifies a gauge." },
      { q: "Do plastic bales use the same tie length as cardboard?", a: "Length still follows finished bale height and depth plus allowance. Plastic bales can expand after ejection, so measure a finished tied bale rather than copying an OCC length blindly." },
    ],
    related: [
      { href: "/resources/baling-wire-for-plastic-bales", label: "Plastic bale wire guide" },
      { href: "/wire/stump", label: "Stump wire" },
      { href: "/wire/gauge/12-gauge", label: "12 gauge hub" },
    ],
  },
  {
    path: "/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire",
    title: "11 vs 12 vs 13 vs 14 Gauge Baling Wire",
    description: "Compare 11, 12, 13, and 14 gauge baling wire diameters, typical break-strength ranges, and common baler uses.",
    h1: "11 vs 12 vs 13 vs 14 gauge baling wire",
    directAnswer:
      "Lower gauge numbers mean thicker wire. Steel diameters are 0.1205 in for 11 ga, 0.1055 in for 12 ga, 0.0915 in for 13 ga, and 0.0800 in for 14 ga. Typical published galvanized single-loop break-strength ranges are about 850–1,050 lb, 600–800 lb, 450–600 lb, and 300–450 lb respectively. Use the baler manual first; 14 ga is typical for standard OCC, 13 ga for heavy OCC, and 12 ga for plastics or high-density loads.",
    kind: "guide",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Which gauge should a cardboard baler use?", a: "14 ga is typical for standard OCC. Step to 13 ga for heavy OCC, and to 13 ga or 12 ga for plastics, foam, or high-density loads. Confirm with the baler manual or current bundle label." },
      { q: "Are the break-strength numbers Bandit mill certificates?", a: "No. They are typical published industry ranges. Strength varies by maker and finish until a supplier certificate is published for a specific SKU." },
    ],
    related: [
      { href: "/resources/wire-gauge-chart", label: "Full gauge and half-gauge chart" },
      { href: "/wire/gauge/14-gauge", label: "14 gauge SKUs" },
      { href: "/wire/gauge/12-gauge", label: "12 gauge SKUs" },
    ],
  },
  {
    path: "/resources/bale-ties-vs-box-wire-vs-stump-wire",
    title: "Bale Ties vs Box Wire vs Stump Wire",
    description: "Compare galvanized single-loop bale ties, 100 lb black annealed box wire, and stump / carrier / stand wire by baler type.",
    h1: "Bale ties vs box wire vs stump wire",
    directAnswer:
      "Manual-tie vertical and closed-end balers use pre-cut single-loop bale ties. Single-ram horizontal auto-tie balers typically use 100 lb black annealed box wire or stem / stump wire, usually 10–12 ga. Two-ram balers use stand / carrier / stump wire, typically 11–12 ga hi-tensile galvanized or 10–11 ga black annealed, about 1,800 lb. Bandit Wire stocks galvanized single-loop ties as catalog SKUs; box and stump wire are available by fast quote.",
    kind: "guide",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Can I use box wire on a two-ram baler?", a: "No. Two-ram machines use stand, carrier, or stump wire, not 100 lb box wire." },
      { q: "Does Bandit Wire sell double-loop ties?", a: "Bandit Wire stocks galvanized single-loop ties. Double-loop and black annealed single-loop ties are not catalog products." },
    ],
    related: [
      { href: "/resources/wire-by-baler-type", label: "Wire by baler type" },
      { href: "/wire/stump", label: "Stump / auto-tie wire" },
      { href: "/wire/order", label: "Shop single-loop ties" },
    ],
  },
  {
    path: "/resources/baling-wire-for-plastic-bales",
    title: "Baling Wire for Plastic Bales",
    description: "Choose gauge and length for plastic, film, and foam bales. Typical 12–13 ga guidance, measuring notes, and matching SKUs.",
    h1: "Baling wire for plastic bales",
    directAnswer:
      "Plastic, film, and foam bales usually need thicker wire than standard OCC. On vertical balers, 13 ga or 12 ga galvanized single-loop ties are typical. Measure the finished bale because plastics rebound: tie length = 2 × bale height + 2 × bale depth + 12–18 inches. Two-ram plastic lines use stump / carrier wire by quote.",
    kind: "guide",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Is 14 gauge enough for plastic bales?", a: "Usually no. 14 ga is typical for standard OCC. Plastics, foam, and high-density loads more often use 13 ga or 12 ga. Confirm with the baler manual." },
      { q: "How many ties does a plastic bale need?", a: "Use every tie slot. Some OEM manuals list more ties for plastics than for OCC. Wrap every strand in one direction only." },
    ],
    related: [
      { href: "/industries/scrap-and-plastics", label: "Scrap and plastics industry page" },
      { href: "/wire/gauge/12-gauge", label: "12 gauge hub" },
      { href: "/resources/how-to-measure-baling-wire", label: "How to measure ties" },
    ],
  },
  {
    path: "/tools/baling-wire-cost-per-bale",
    title: "Baling Wire Cost Per Bale Calculator",
    description: "Estimate single-loop bale-tie cost per bale from catalog bundle counts and published bundle prices, then send the SKU to a freight-included quote.",
    h1: "Baling wire cost per bale calculator",
    directAnswer:
      "Single-loop cost per bale = (ties used per bale ÷ ties per bundle) × published bundle price. Freight is quoted separately. Select a catalog SKU, enter ties per bale, and send that SKU and quantity to the quote form. Continuous box or stump wire uses coil or spool yield instead of pre-cut ties.",
    kind: "tool",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "Does the calculator include freight?", a: "No. It uses published bundle prices before freight. Request a freight-included quote for the delivered total." },
      { q: "How do I calculate cost per bale for stump wire?", a: "Continuous wire uses feet or pounds per spool, tie length, and wires per bale. Request a stump-wire quote with the baler make and model." },
    ],
    related: [
      { href: "/quote", label: "Request a freight-included quote" },
      { href: "/wire/order", label: "Catalog" },
      { href: "/tools/baling-wire-cost-per-bale", label: "Calculator" },
    ],
  },
  {
    path: "/delivery",
    title: "Nationwide Baling Wire Delivery and Freight",
    description: "Bandit Wire ships nationwide by LTL freight. 5-bundle minimum, bundles vs pallets, liftgate vs dock receiving, and freight-included quotes. No published transit times.",
    h1: "Nationwide delivery and freight",
    directAnswer:
      "Bandit Wire ships nationwide from regional warehouses by LTL freight. Single-loop wire has a 5-bundle minimum per SKU, or a full pallet when quantity reaches that SKU's gaylord count. Quotes include delivered freight to a commercial dock or with liftgate as needed. Transit time is confirmed on the quote; this page does not publish carrier schedules.",
    kind: "delivery",
    lastModified: DATE,
    changeFrequency: "monthly",
    priority: 0.7,
    faqs: [
      { q: "What is the minimum order?", a: "Single-loop wire is sold by the bundle with a 5-bundle minimum per SKU, or by the full pallet." },
      { q: "Do I need a liftgate?", a: "If the site has no dock-high door or forklift that can unload a pallet, a liftgate is usually required. Standard LTL liftgates commonly max out around 2,500 lb. The median Bandit Wire full pallet is about 2,450 lb, and many full pallets weigh about 2,400–3,300 lb." },
      { q: "Where does the wire ship from?", a: "Bandit Wire ships nationwide from regional warehouses. Quotes confirm freight to the receiving address. This page does not list warehouse locations." },
    ],
    related: [
      { href: "/resources/gaylord-pallet-delivery", label: "Gaylord and pallet receiving" },
      { href: "/quote", label: "Request a freight-included quote" },
      { href: "/resources/reorder-and-auto-delivery", label: "Recurring delivery" },
    ],
  },
];

export const SEO_PAGE_PATHS = SEO_PAGES.map((page) => page.path);

export function getSeoPage(path: string): SeoPage | undefined {
  return SEO_PAGES.find((page) => page.path === path);
}

export function getBalerBrand(slug: string) {
  return BALER_BRANDS.find((brand) => brand.slug === slug);
}

export function getIndustryPage(slug: string) {
  return INDUSTRY_PAGES.find((page) => page.slug === slug);
}

export function seoPagesByKind(kind: SeoPageKind): SeoPage[] {
  return SEO_PAGES.filter((page) => page.kind === kind);
}

export const BLOG_CANONICAL_REDIRECTS = [
  { source: "/blog/how-to-choose-bale-wire", destination: "/resources/choose-bale-wire" },
  { source: "/blog/how-to-calculate-bale-wire-cost-per-bale", destination: "/tools/baling-wire-cost-per-bale" },
  { source: "/blog/how-to-read-a-bale-wire-gauge-chart-1776088916338-0", destination: "/resources/wire-gauge-chart" },
] as const;

export const REDIRECTED_BLOG_SLUGS = new Set(
  BLOG_CANONICAL_REDIRECTS.map((row) => row.source.replace("/blog/", ""))
);
