/** Authentic assets already in the repo. Future verified photos can replace slot sources. */
export const AUTHENTIC_IMAGES = {
  tieBundle: {
    src: "/wire/galvanized-tie-bundle-approved.png",
    alt: "Galvanized single-loop bale tie bundle",
    width: 1254,
    height: 1254,
  },
  wrappedBundle: {
    src: "/wire/wrapped-tie-bundle-approved.png",
    alt: "Wrapped bundle of galvanized single-loop bale ties",
    width: 1254,
    height: 1254,
  },
  singleTie: {
    src: "/wire/single-tie-approved.png",
    alt: "Single-loop bale tie showing the looped end and straight end",
    width: 1024,
    height: 1536,
  },
} as const;

export type ImageSlotId =
  | "baler-60x30"
  | "baler-72x30"
  | "horizontal-autotie-stump"
  | "single-loop-anatomy"
  | "pallet-freight";

export const IMAGE_SLOTS: Record<
  ImageSlotId,
  { id: ImageSlotId; label: string; alt: string; aspect: string; futurePath: string }
> = {
  "baler-60x30": {
    id: "baler-60x30",
    label: "60×30 vertical baler photo",
    alt: "60×30 vertical baler with a tied cardboard bale",
    aspect: "4 / 3",
    futurePath: "/images/verified-60x30-vertical-baler.jpg",
  },
  "baler-72x30": {
    id: "baler-72x30",
    label: "72×30 vertical baler photo",
    alt: "72×30 vertical baler producing a wide cardboard bale secured with bale ties",
    aspect: "4 / 3",
    futurePath: "/images/verified-72x30-vertical-baler.jpg",
  },
  "horizontal-autotie-stump": {
    id: "horizontal-autotie-stump",
    label: "Horizontal auto-tie baler and stump wire photo",
    alt: "Horizontal auto-tie baler fed by a stump wire spool",
    aspect: "16 / 9",
    futurePath: "/images/verified-horizontal-autotie-stump-wire.jpg",
  },
  "single-loop-anatomy": {
    id: "single-loop-anatomy",
    label: "Single-loop tie anatomy photo",
    alt: "Single-loop bale tie showing the looped end and straight end",
    aspect: "3 / 1",
    futurePath: "/images/verified-single-loop-bale-tie.jpg",
  },
  "pallet-freight": {
    id: "pallet-freight",
    label: "Pallet and freight photo",
    alt: "Palletized bundles of galvanized bale ties ready for freight delivery",
    aspect: "3 / 2",
    futurePath: "/images/verified-bale-tie-pallet-freight.jpg",
  },
};
