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
  imageSlot: "baler-60x30" | "baler-72x30";
};

export const BALER_SIZES: BalerSizeGuide[] = [
  {
    id: "60x30",
    label: "60×30",
    title: "60×30 vertical baler",
    summary:
      "Common retail and grocery mill-size vertical. For a standard 48 in high × 30 in deep bale, 14 ft single-loop ties are typical, usually 4–5 ties per bale wrapped in one direction only.",
    typicalLengthsFt: [14],
    typicalGauges: [13, 13.5, 14, 14.5],
    notes:
      "Typical cardboard range is 13–14 ga. Confirm with the current bundle label or the measuring formula: 2 × bale height + 2 × bale depth + 12–18 in.",
    imageSlot: "baler-60x30",
  },
  {
    id: "72x30",
    label: "72×30",
    title: "72×30 vertical baler",
    summary:
      "Wider distribution and warehouse vertical. A standard 72 × 30 × 48 in bale still typically uses 14 ft ties because length follows height and depth, not width. Typical wrap is 5–6 ties per bale in one direction only.",
    typicalLengthsFt: [14],
    typicalGauges: [12, 12.5, 13, 13.5, 14],
    notes:
      "Typical vertical range is 12–14 ga. Heavier or denser material may step down a gauge. Confirm with the label or the measuring formula.",
    imageSlot: "baler-72x30",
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
