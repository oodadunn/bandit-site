import { getBoxWire, getStumpSpool, getWireSku, type WireSku } from "@/lib/wire-catalog";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";

export type QuoteProductKind = "single-loop" | "stump" | "box";

export type QuoteProduct = {
  id: string;
  name: string;
  kind: QuoteProductKind;
  packageLabel: string;
  minQty: number;
  gauge: number;
  lengthFt: number | null;
  gaylordQty: number | null;
  wireSku?: WireSku;
};

export function getQuoteProduct(id: string | null | undefined): QuoteProduct | null {
  const productId = id?.trim();
  if (!productId) return null;

  const tie = getWireSku(productId);
  if (tie) {
    return {
      id: tie.sku,
      name: tie.name,
      kind: "single-loop",
      packageLabel: `${tie.tiesPerBundle} ties / ${tie.weightLb} lb bundle`,
      minQty: MIN_BUNDLES_PER_SKU,
      gauge: tie.gauge,
      lengthFt: tie.lengthFt,
      gaylordQty: tie.bundlesPerGaylord,
      wireSku: tie,
    };
  }

  const spool = getStumpSpool(productId);
  if (spool) {
    return {
      id: spool.id,
      name: spool.name,
      kind: "stump",
      packageLabel: `~${spool.weightLb.toLocaleString()} lb spool`,
      minQty: 1,
      gauge: spool.gauge,
      lengthFt: null,
      gaylordQty: null,
    };
  }

  const box = getBoxWire(productId);
  if (box) {
    return {
      id: box.id,
      name: box.name,
      kind: "box",
      packageLabel: `${box.weightLb} lb carton · ${box.cartonsPerSkid} / skid`,
      minQty: 1,
      gauge: box.gauge,
      lengthFt: null,
      gaylordQty: box.cartonsPerSkid,
    };
  }

  return null;
}

export function isHorizontalQuoteSku(id: string | null | undefined): boolean {
  const product = getQuoteProduct(id);
  return product?.kind === "stump" || product?.kind === "box";
}

export function quoteFamilyFromParams(input: {
  service?: string | null;
  sku?: string | null;
}): QuoteProductKind {
  const service = input.service?.trim().toLowerCase() ?? "";
  if (service === "stump" || service === "carrier" || service === "auto-tie") return "stump";
  if (service === "box" || service === "box-wire") return "box";
  const product = getQuoteProduct(input.sku);
  if (product?.kind === "stump" || product?.kind === "box") return product.kind;
  return "single-loop";
}

export function clampQuoteQuantity(kind: QuoteProductKind, quantity: number): number {
  const qty = Math.floor(Number(quantity));
  const minQty = kind === "single-loop" ? MIN_BUNDLES_PER_SKU : 1;
  if (!Number.isFinite(qty)) return minQty;
  return Math.min(999, Math.max(minQty, qty));
}
