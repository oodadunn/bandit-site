import { WIRE_CATALOG, type WireSku } from "./wire-catalog";

export type BalerSizeId = "48x30" | "60x30" | "72x30";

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
    id: "48x30",
    label: "48×30",
    title: "48×30 vertical baler",
    summary:
      "Max-Pak 48 in verticals make a 30 × 48 × 48 in bale. Typical wrap is 13–14 ft single-loop ties, 4 ties per bale (4–5 on the high-density MP4820-66-7), in one direction only.",
    typicalLengthsFt: [13, 14],
    typicalGauges: [12, 13, 13.5, 14, 14.5],
    notes:
      "MP48HD-10 and MP48HD-15 typically use 14 ga for standard OCC or 13 ga for heavy OCC. MP4820-66-7 high-density loads typically use 13 ga or 12 ga. Confirm with the current bundle label or the measuring formula: 2 × bale height + 2 × bale depth + 12–18 in.",
    imageSlot: "baler-60x30",
  },
  {
    id: "60x30",
    label: "60×30",
    title: "60×30 vertical baler",
    summary:
      "Common retail and grocery mill-size vertical. For a standard 48 in high × 30 in deep bale, 14 ft single-loop ties are typical. Use every tie slot; typically 4–6 ties per bale depending on the baler, wrapped in one direction only. Max-Pak 60 in models list the same bale as 30 × 48 × 60 in.",
    typicalLengthsFt: [14],
    typicalGauges: [12, 13, 13.5, 14, 14.5],
    notes:
      "Typical cardboard range is 13–14 ga. Max-Pak MP6020 high-density models often step to 12–13 ga. Confirm with the current bundle label or the measuring formula: 2 × bale height + 2 × bale depth + 12–18 in.",
    imageSlot: "baler-60x30",
  },
  {
    id: "72x30",
    label: "72×30",
    title: "72×30 vertical baler",
    summary:
      "Wider distribution and warehouse vertical. A standard 72 × 30 × 48 in bale still typically uses 14 ft ties because length follows height and depth, not width. Typical wrap is 5–6 ties per bale in one direction only. Max-Pak MP7242 uses a 42 in chamber and 15–16 ft ties.",
    typicalLengthsFt: [14, 15, 16],
    typicalGauges: [12, 12.5, 13, 13.5, 14],
    notes:
      "Typical vertical range is 12–14 ga. Heavier or denser material may step down a gauge. Extra-deep 42 in chambers such as Max-Pak MP7242 need 15–16 ft ties. Confirm with the label or the measuring formula.",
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
