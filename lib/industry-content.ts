import { MATERIALS } from "@/app/materials/data";
import { BALERS } from "@/app/balers/data";
import type { IndustrySlug } from "@/lib/seo-pages";

export type IndustryContent = {
  materials: string[];
  balerNotes: string[];
  wireNotes: string[];
  skuGauges: number[];
};

function materialNames(ids: string[]): string[] {
  return ids
    .map((id) => MATERIALS.find((material) => material.id === id))
    .filter(Boolean)
    .map((material) => `${material!.commonName} (${material!.isriCode}): ${material!.description}`);
}

function balerExamples(predicate: (make: string, type: string) => boolean, limit = 4): string[] {
  return BALERS.filter((baler) => predicate(baler.make, baler.type))
    .slice(0, limit)
    .map((baler) => `${baler.fullName}: ${baler.wireGauge}; ${baler.wireLength ?? "measure finished bale"}; ${baler.wiresPerBale} wires typical`);
}

export const INDUSTRY_CONTENT: Record<IndustrySlug, IndustryContent> = {
  "grocery-retail": {
    materials: materialNames(["occ"]),
    balerNotes: [
      "Most grocery and retail back rooms run a vertical cardboard baler.",
      ...balerExamples((make, type) => type === "vertical" && /PTR|Harmony|Marathon|Max-Pak|BACE|Cram-A-Lot/i.test(make)),
    ],
    wireNotes: [
      "Standard OCC is often 14 ga; heavy or wet OCC steps to 13 ga.",
      "Standard 60×30 and 72×30 vertical bales typically use 14 ft ties.",
      "Use every tie slot and wrap in one direction only.",
    ],
    skuGauges: [14, 13],
  },
  "distribution-centers": {
    materials: materialNames(["occ", "mixed-paper"]),
    balerNotes: [
      "DCs often run 60 in or 72 in verticals, and some high-volume sites run horizontal auto-tie.",
      ...balerExamples((make, type) => type === "vertical" && /Marathon|Max-Pak|PTR/i.test(make)),
    ],
    wireNotes: [
      "Vertical DC balers typically use 14 ft single-loop ties.",
      "Typical 72 in verticals run 5–6 ties per bale, one direction only.",
      "Horizontal auto-tie lines need box or stump wire by quote.",
    ],
    skuGauges: [14, 13],
  },
  "material-recovery-facilities": {
    materials: materialNames(["occ", "pet-clear", "hdpe-natural"]),
    balerNotes: [
      "MRFs commonly run two-ram or horizontal auto-tie balers for outbound commodities.",
      ...balerExamples((make, type) => type === "two-ram" || type === "horizontal"),
    ],
    wireNotes: [
      "Two-ram balers use stand / carrier / stump wire, not 100 lb box wire.",
      "Single-ram auto-tie balers typically use 10–12 ga box or stem wire.",
      "Manual-tie verticals on the same site still use single-loop ties.",
    ],
    skuGauges: [12, 13],
  },
  "corrugated-box-plants": {
    materials: materialNames(["occ", "ds-occ", "ncc"]),
    balerNotes: [
      "Box plants often make denser OCC bales than retail stores.",
      ...balerExamples((make, type) => type === "vertical" && /Max-Pak|Marathon|Cram-A-Lot/i.test(make)),
    ],
    wireNotes: [
      "High-density and extra-deep chambers more often need 13 ga or 12 ga.",
      "Standard mill-size verticals still typically use 14 ft ties.",
      "42 in deep chambers need longer ties; 14 ft is too short.",
    ],
    skuGauges: [13, 12],
  },
  "scrap-and-plastics": {
    materials: materialNames(["pet-clear", "hdpe-natural", "ldpe-film", "mixed-plastic"]),
    balerNotes: [
      "Plastic and scrap bales rebound more than OCC, so finished-bale measurement matters.",
      ...balerExamples((make, type) => type === "two-ram" || type === "vertical"),
    ],
    wireNotes: [
      "Vertical plastic bales often use 13 ga or 12 ga single-loop ties.",
      "Two-ram scrap balers use hi-tensile or black annealed stump / carrier wire.",
      "Confirm tie count from the OEM manual; some plastics programs use every slot.",
    ],
    skuGauges: [12, 13],
  },
};
