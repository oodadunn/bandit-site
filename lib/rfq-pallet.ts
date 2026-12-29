/**
 * Pallet-fill math for one-off RFQ line items.
 * Single-loop counts come from the verified catalog; box wire and tall stem
 * use the mill pack rules (36/45 cartons, 1 spool per pallet, 12/24 truck).
 */
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export const RFQ_WIRE_TYPES = [
  "Single-Loop Ties",
  "Double-Loop Ties",
  "Auto-Tie Box Wire",
  "Stand / Tall Stem",
] as const;
export type RfqWireType = (typeof RFQ_WIRE_TYPES)[number];

export const RFQ_GAUGES = ["10 GA", "11 GA", "12 GA", "12.5 GA", "13 GA", "13.5 GA", "14 GA", "14.5 GA", "15 GA"] as const;
export type RfqGauge = (typeof RFQ_GAUGES)[number];

export const RFQ_FINISHES = ["Black Annealed", "Galvanized", "Galv High-Tensile"] as const;
export type RfqFinish = (typeof RFQ_FINISHES)[number];

export const RFQ_CADENCES = ["One-Time", "Monthly", "Bi-Weekly", "Quarterly"] as const;
export type RfqCadence = (typeof RFQ_CADENCES)[number];

export const RFQ_SIZE_OPTIONS: Record<RfqWireType, string[]> = {
  "Single-Loop Ties": [
    "7 ft", "8 ft", "9 ft", "10 ft", "11 ft", "12 ft", "13 ft", "14 ft", "15 ft",
    "16 ft", "17 ft", "18 ft", "19 ft", "20 ft", "21 ft", "21.5 ft", "22 ft",
  ],
  "Double-Loop Ties": ["9 ft", "10 ft", "11 ft", "12 ft", "13 ft", "14 ft", "15 ft", "16 ft", "17 ft", "18 ft"],
  "Auto-Tie Box Wire": ["100 lb Cartons (36/skid)", "50 lb Cartons (45/skid)"],
  "Stand / Tall Stem": ["~1,800 lb Tall Stem", "~1,500 lb Spool", "~2,000 lb Spool"],
};

export const RFQ_UNIT_OPTIONS: Record<RfqWireType, string[]> = {
  "Single-Loop Ties": ["Bundles (62)", "Bundles (125)", "Bundles (250)", "Full Pallets"],
  "Double-Loop Ties": ["Bundles (125)", "Bundles (250)", "Full Pallets"],
  "Auto-Tie Box Wire": ["Skids", "Cartons"],
  "Stand / Tall Stem": ["Spools", "Half Truck (12)", "Full Truck (24)"],
};

export type RfqLineInput = {
  wireType: string;
  gauge: string;
  finish: string;
  sizeSpec: string;
  unit: string;
  qty: number | string;
  destZip?: string;
  destCity?: string | null;
  cadence?: string;
};

export type LineSpecResult = {
  summary: string;
  qtySummary: string;
  priceBasis: string;
  billingUnits: number;
  grossLb: number;
  fullPalletQty: number | null;
  fullPalletLabel: string;
  palletFillText: string;
  palletFillTone?: "success" | "warning";
  snapQty?: number;
  snapLabel?: string;
};

export function parseNum(value: string | number | null | undefined, fallback: number): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  const cleaned = Number(String(value ?? "").replace(/[^0-9.]/g, ""));
  return Number.isFinite(cleaned) && cleaned >= 0 ? cleaned : fallback;
}

export function money(n: number): string {
  return `$${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isRfqWireType(value: unknown): value is RfqWireType {
  return typeof value === "string" && (RFQ_WIRE_TYPES as readonly string[]).includes(value);
}

export function defaultLineForType(wireType: RfqWireType): Pick<RfqLineInput, "wireType" | "gauge" | "finish" | "sizeSpec" | "unit"> {
  return {
    wireType,
    gauge: wireType === "Stand / Tall Stem" ? "10 GA" : "13 GA",
    finish: wireType === "Single-Loop Ties" || wireType === "Double-Loop Ties" ? "Galvanized" : "Black Annealed",
    sizeSpec: RFQ_SIZE_OPTIONS[wireType][0],
    unit: RFQ_UNIT_OPTIONS[wireType][0],
  };
}

function lookupSingleLoopPallet(gaugeLabel: string, sizeSpec: string, tiesPerBundle: number): [number, number] | null {
  const gauge = parseNum(gaugeLabel, 0);
  const lengthFt = parseNum(sizeSpec, 0);
  const sku = WIRE_CATALOG.find(
    (row) => row.gauge === gauge && row.lengthFt === lengthFt && row.tiesPerBundle === tiesPerBundle
  );
  if (!sku || sku.bundlesPerGaylord == null) return null;
  return [sku.weightLb, sku.bundlesPerGaylord];
}

export function getLineSpecs(line: RfqLineInput): LineSpecResult {
  const q = Math.max(0, Math.round(parseNum(line.qty, 0)));

  if (line.wireType === "Auto-Tie Box Wire") {
    const is100 = line.sizeSpec.startsWith("100");
    const perSkid = is100 ? 36 : 45;
    const cartons = line.unit === "Skids" ? q * perSkid : q;
    const grossLb =
      line.unit === "Skids"
        ? q * (is100 ? 3720 : 2370)
        : cartons * (is100 ? 100 : 50) + (cartons > 0 ? 120 : 0);
    const rem = cartons % perSkid;
    const fullSkids = Math.floor(cartons / perSkid);
    const pct = rem === 0 && cartons > 0 ? 100 : Math.round((rem / perSkid) * 100);
    const toFill = rem === 0 ? 0 : perSkid - rem;

    return {
      summary: `${line.gauge} ${line.finish} Box Wire · ${is100 ? "100#" : "50#"}`,
      qtySummary: `${q} ${line.unit} (${cartons} ctns)`,
      priceBasis: is100 ? "$ / 100# ctn" : "$ / 50# ctn",
      billingUnits: cartons,
      grossLb,
      fullPalletQty: perSkid,
      fullPalletLabel: `${perSkid} cartons / pallet`,
      palletFillText:
        cartons === 0
          ? `0 / ${perSkid} ctns`
          : rem === 0
            ? `${fullSkids} full pallet${fullSkids === 1 ? "" : "s"} (100%)`
            : `${fullSkids > 0 ? `${fullSkids} full + ` : ""}${rem}/${perSkid} (${pct}%) · +${toFill} fills pallet`,
      palletFillTone: cartons > 0 && rem === 0 ? "success" : cartons > 0 ? "warning" : undefined,
      snapQty: line.unit === "Cartons" && toFill > 0 ? cartons + toFill : undefined,
      snapLabel: line.unit === "Cartons" && toFill > 0 ? `Fill to ${cartons + toFill}` : undefined,
    };
  }

  if (line.wireType === "Stand / Tall Stem") {
    const lbPerSpool = line.sizeSpec.includes("1,500") ? 1500 : line.sizeSpec.includes("2,000") ? 2000 : 1800;
    const spools = line.unit === "Full Truck (24)" ? q * 24 : line.unit === "Half Truck (12)" ? q * 12 : q;
    const grossLb = spools * lbPerSpool;
    const nextTier = spools < 12 ? 12 : spools < 24 ? 24 : 0;
    const tierNote =
      spools >= 24
        ? `${spools} pallets (Full truckload delivered tier)`
        : spools >= 12
          ? `${spools} pallets (Half-truck tier · +${24 - spools} for full truck)`
          : `${spools} pallet${spools === 1 ? "" : "s"} (+${12 - spools} unlocks half-truck tier)`;

    return {
      summary: `${line.gauge} ${line.finish} ${line.sizeSpec}`,
      qtySummary: `${spools} spools`,
      priceBasis: "$ / CWT",
      billingUnits: grossLb / 100,
      grossLb,
      fullPalletQty: 1,
      fullPalletLabel: "1 spool / pallet (12 half-TL · 24 TL)",
      palletFillText: tierNote,
      palletFillTone: spools >= 12 ? "success" : undefined,
      snapQty: line.unit === "Spools" && nextTier > 0 ? nextTier : undefined,
      snapLabel: line.unit === "Spools" && nextTier > 0 ? (nextTier === 12 ? "Bump to 12" : "Bump to 24") : undefined,
    };
  }

  const gaugeKey = line.gauge.replace(" GA", "");
  const countMatch = line.unit.match(/\((\d+)\)/);
  const tiesPerBundle = countMatch ? Number(countMatch[1]) : 250;
  const exact = line.wireType === "Single-Loop Ties" ? lookupSingleLoopPallet(gaugeKey, line.sizeSpec, tiesPerBundle) : null;

  if (exact) {
    const [wtPerBdl, bpp] = exact;
    const bundles = line.unit === "Full Pallets" ? q * bpp : q;
    const rem = bundles % bpp;
    const fullPallets = Math.floor(bundles / bpp);
    const toFill = rem === 0 ? 0 : bpp - rem;
    const pct = rem === 0 && bundles > 0 ? 100 : Math.round((rem / bpp) * 100);
    const tare = rem === 0 && bundles > 0 ? fullPallets * 130 : fullPallets * 130 + (rem > 0 ? 35 : 0);
    const grossLb = Math.round(bundles * wtPerBdl + tare);

    return {
      summary: `${line.gauge} ${line.finish} ${line.wireType} · ${line.sizeSpec}`,
      qtySummary: line.unit === "Full Pallets" ? `${q} pallet${q === 1 ? "" : "s"} (${bundles} bdls)` : `${q} ${line.unit}`,
      priceBasis: "$ / lb",
      billingUnits: Math.round(bundles * wtPerBdl),
      grossLb,
      fullPalletQty: bpp,
      fullPalletLabel: `${bpp} bdls / pallet (verified)`,
      palletFillText:
        bundles === 0
          ? `0 / ${bpp} bdls`
          : rem === 0
            ? `${fullPallets} full pallet${fullPallets === 1 ? "" : "s"} (100% — unlocks full-pallet rate)`
            : `${fullPallets > 0 ? `${fullPallets} full + ` : ""}${rem}/${bpp} (${pct}%) · +${toFill} fills pallet`,
      palletFillTone: bundles > 0 && rem === 0 ? "success" : bundles > 0 ? "warning" : undefined,
      snapQty: line.unit !== "Full Pallets" && toFill > 0 ? bundles + toFill : undefined,
      snapLabel: line.unit !== "Full Pallets" && toFill > 0 ? `Fill to ${bundles + toFill}` : undefined,
    };
  }

  const lengthFt = parseNum(line.sizeSpec, 14);
  const gaugeNum = parseNum(line.gauge, 14);
  const lbPerFt = gaugeNum <= 11 ? 0.039 : gaugeNum <= 12 ? 0.03 : gaugeNum <= 13 ? 0.022 : gaugeNum <= 14 ? 0.017 : 0.014;
  const lbPerBundle = Math.round(lengthFt * lbPerFt * tiesPerBundle);
  const grossLb = line.unit === "Full Pallets" ? q * 2400 : q * lbPerBundle + (q > 0 ? 35 : 0);

  return {
    summary: `${line.gauge} ${line.finish} ${line.wireType} · ${line.sizeSpec}`,
    qtySummary: `${q} ${line.unit}`,
    priceBasis: "$ / lb",
    billingUnits: grossLb,
    grossLb,
    fullPalletQty: null,
    fullPalletLabel: line.wireType === "Double-Loop Ties" ? "Confirm pallet qty w/ mill" : "Check stocked bundle count",
    palletFillText:
      line.wireType === "Double-Loop Ties"
        ? "Mill confirms bundles/pallet on quote"
        : "Try 125 or 250 count for exact pallet qty",
  };
}

export function lineLandedCost(billingUnits: number, unitPrice: number, freightUsd: number): {
  material: number;
  freight: number;
  landed: number;
} {
  const material = Math.max(0, billingUnits) * Math.max(0, unitPrice);
  const freight = Math.max(0, freightUsd);
  return { material, freight, landed: material + freight };
}

export function sellFromLanded(landed: number, marginPct: number): number {
  const margin = Number.isFinite(marginPct) ? marginPct / 100 : 0.2;
  if (margin >= 0.9) return landed;
  return landed / (1 - margin);
}
