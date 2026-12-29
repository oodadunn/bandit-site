/**
 * Published customer retail for black annealed box wire and stand / stump / stem spools.
 * Wholesale mill cost and vendor identity stay off this module.
 *
 * Effective 2027-01-04. Box and 1–11 / 12-spool stem prices are before freight.
 * The 24-spool truckload stem price is delivered in standard regions; West Coast
 * and Florida are confirmed on the quote.
 */
import { getBoxWire, getStumpSpool, type BoxWire, type StumpSpool } from "@/lib/wire-catalog";

export const HORIZONTAL_RETAIL_EFFECTIVE_DATE = "2027-01-04";
export const HORIZONTAL_RETAIL_EFFECTIVE_LABEL = "January 4, 2027";

export const BOX_100_CARTON_RETAIL = 139.33;
export const BOX_100_SKID_RETAIL = 5016;
export const BOX_100_CARTONS_PER_SKID = 36;

export const BOX_50_CARTON_RETAIL = 79.57;
export const BOX_50_SKID_RETAIL = 3580.8;
export const BOX_50_CARTONS_PER_SKID = 45;

export const BA_STEM_WEIGHT_LB = 1800;
export const BA_STEM_CWT = 18;

export const BA_STEM_1_11_CWT_RETAIL = 123.07;
export const BA_STEM_1_11_SPOOL_RETAIL = 2215.2;
export const BA_STEM_12_CWT_RETAIL = 119.07;
export const BA_STEM_12_SPOOL_RETAIL = 2143.2;
export const BA_STEM_24_CWT_RETAIL = 115.33;
export const BA_STEM_24_SPOOL_RETAIL = 2076;

export type HorizontalPriceKind = "box" | "stump";

export type HorizontalRetailQuote = {
  sku: string;
  kind: HorizontalPriceKind;
  quantity: number;
  quoteOnRequest: boolean;
  unitAmountCents: number | null;
  lineTotalCents: number | null;
  unitLabel: string;
  tierLabel: string;
  freightNote: string;
  delivered: boolean;
};

function dollarsToCents(amount: number): number {
  return Math.round(amount * 100);
}

export function boxCartonRetail(weightLb: 50 | 100): number {
  return weightLb === 50 ? BOX_50_CARTON_RETAIL : BOX_100_CARTON_RETAIL;
}

export function boxSkidRetail(weightLb: 50 | 100): number {
  return weightLb === 50 ? BOX_50_SKID_RETAIL : BOX_100_SKID_RETAIL;
}

export function boxCartonsPerSkid(weightLb: 50 | 100): number {
  return weightLb === 50 ? BOX_50_CARTONS_PER_SKID : BOX_100_CARTONS_PER_SKID;
}

export function boxLineTotalDollars(weightLb: 50 | 100, quantity: number): number {
  const qty = Math.max(0, Math.floor(quantity));
  const perSkid = boxCartonsPerSkid(weightLb);
  const skids = Math.floor(qty / perSkid);
  const remainder = qty % perSkid;
  return Math.round((skids * boxSkidRetail(weightLb) + remainder * boxCartonRetail(weightLb)) * 100) / 100;
}

export type StemRetailTier = "1-11" | "12" | "24";

export function stemRetailTier(quantity: number): StemRetailTier {
  const qty = Math.max(1, Math.floor(quantity));
  if (qty >= 24) return "24";
  if (qty >= 12) return "12";
  return "1-11";
}

export function stemSpoolRetail(quantity: number): number {
  const tier = stemRetailTier(quantity);
  if (tier === "24") return BA_STEM_24_SPOOL_RETAIL;
  if (tier === "12") return BA_STEM_12_SPOOL_RETAIL;
  return BA_STEM_1_11_SPOOL_RETAIL;
}

export function stemCwtRetail(quantity: number): number {
  const tier = stemRetailTier(quantity);
  if (tier === "24") return BA_STEM_24_CWT_RETAIL;
  if (tier === "12") return BA_STEM_12_CWT_RETAIL;
  return BA_STEM_1_11_CWT_RETAIL;
}

export function isBlackAnnealedStem(spool: StumpSpool): boolean {
  return spool.finish === "Black Annealed";
}

export function horizontalRetailQuote(sku: string, quantity: number): HorizontalRetailQuote | null {
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const box = getBoxWire(sku);
  if (box) return boxRetailQuote(box, qty);
  const spool = getStumpSpool(sku);
  if (spool) return stemRetailQuote(spool, qty);
  return null;
}

function boxRetailQuote(box: BoxWire, quantity: number): HorizontalRetailQuote {
  const lineTotal = boxLineTotalDollars(box.weightLb, quantity);
  const unitAmount = Math.round((lineTotal / quantity) * 100) / 100;
  const perSkid = box.cartonsPerSkid;
  const fullSkid = quantity >= perSkid && quantity % perSkid === 0;
  return {
    sku: box.id,
    kind: "box",
    quantity,
    quoteOnRequest: false,
    unitAmountCents: dollarsToCents(unitAmount),
    lineTotalCents: dollarsToCents(lineTotal),
    unitLabel: quantity === 1 ? "carton" : "cartons",
    tierLabel: fullSkid
      ? `${quantity / perSkid} full skid${quantity / perSkid === 1 ? "" : "s"} · ${perSkid} cartons / skid`
      : `${box.weightLb} lb carton · full skid is ${perSkid} cartons`,
    freightNote: "Published carton and skid prices are before freight.",
    delivered: false,
  };
}

function stemRetailQuote(spool: StumpSpool, quantity: number): HorizontalRetailQuote {
  if (!isBlackAnnealedStem(spool)) {
    return {
      sku: spool.id,
      kind: "stump",
      quantity,
      quoteOnRequest: true,
      unitAmountCents: null,
      lineTotalCents: null,
      unitLabel: quantity === 1 ? "spool" : "spools",
      tierLabel: "Quote on request",
      freightNote: "Galvanized high-tensile spools are quoted on request because of tight supply and extended lead times.",
      delivered: false,
    };
  }

  const tier = stemRetailTier(quantity);
  const unit = stemSpoolRetail(quantity);
  const cwt = stemCwtRetail(quantity);
  const delivered = tier === "24";
  const lineTotal = Math.round(unit * quantity * 100) / 100;
  const tierLabel =
    tier === "24"
      ? `24-spool truckload · $${cwt.toFixed(2)}/cwt delivered`
      : tier === "12"
        ? `12-spool tier · $${cwt.toFixed(2)}/cwt`
        : `1–11 spools · $${cwt.toFixed(2)}/cwt`;

  return {
    sku: spool.id,
    kind: "stump",
    quantity,
    quoteOnRequest: false,
    unitAmountCents: dollarsToCents(unit),
    lineTotalCents: dollarsToCents(lineTotal),
    unitLabel: quantity === 1 ? "spool" : "spools",
    tierLabel,
    freightNote: delivered
      ? "24-spool truckload pricing is delivered in standard regions. West Coast and Florida delivered totals are confirmed on the quote."
      : "Published spool prices are before freight.",
    delivered,
  };
}

export function horizontalQuantityPresets(sku: string): Array<{ quantity: number; label: string }> {
  const box = getBoxWire(sku);
  if (box) {
    return [
      { quantity: 1, label: "1 carton" },
      { quantity: box.cartonsPerSkid, label: `Full skid (${box.cartonsPerSkid} cartons)` },
    ];
  }
  const spool = getStumpSpool(sku);
  if (spool) {
    return [
      { quantity: 1, label: "1 spool" },
      { quantity: 12, label: "12 spools" },
      { quantity: 24, label: "24-spool truckload" },
    ];
  }
  return [];
}
