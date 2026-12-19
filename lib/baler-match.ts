import { WIRE_CATALOG, type WireSku } from "./wire-catalog";

export type BalerSizeId = "60x30" | "72x30";

export type BalerSizeGuide = {
  id: BalerSizeId;
  label: string;
  title: string;
  summary: string;
  typicalLengthsFt: number[];
  typicalGauges: number[];
  notes: string;
};

export const BALER_SIZES: BalerSizeGuide[] = [
  {
    id: "60x30",
    label: "60×30",
    title: "60×30 vertical baler",
    summary: "Common retail and grocery mill-size vertical. Most operations land on 12–14 ft single-loop ties.",
    typicalLengthsFt: [12, 13, 14],
    typicalGauges: [13, 13.5, 14, 14.5],
    notes: "Confirm against the label on your current bundle. Tie length should wrap the bale with enough overlap to twist.",
  },
  {
    id: "72x30",
    label: "72×30",
    title: "72×30 vertical baler",
    summary: "Wider distribution and warehouse vertical. Most operations land on 14–16 ft single-loop ties.",
    typicalLengthsFt: [14, 15, 16],
    typicalGauges: [12, 12.5, 13, 13.5, 14],
    notes: "Confirm against the label on your current bundle. Heavier OCC often steps down a gauge (thicker wire).",
  },
];

export function getBalerSize(id: string): BalerSizeGuide | undefined {
  return BALER_SIZES.find((b) => b.id === id);
}

export function matchTiesForBaler(id: BalerSizeId): WireSku[] {
  const guide = getBalerSize(id);
  if (!guide) return [];
  return WIRE_CATALOG.filter(
    (p) => guide.typicalLengthsFt.includes(p.lengthFt) && guide.typicalGauges.includes(p.gauge)
  );
}
