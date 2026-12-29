/** Editorial Bandit Wire photography served from /public/images/bandit. */
export const BANDIT_PHOTOS = {
  hero: {
    src: "/images/bandit/hero-baler-wire-editorial.jpg",
    alt: "Five-wire vertical-baler OCC bale with galvanized single-loop ties in a bright warehouse",
    width: 1280,
    height: 720,
  },
  baler60x30: {
    src: "/images/bandit/vertical-baler-60x30.jpg",
    alt: "Dark forest-green 60 by 30 inch vertical downstroke baler with two pallet-free five-wire OCC cardboard bales in a charcoal warehouse",
    width: 1280,
    height: 720,
    aspect: "4/3" as const,
  },
  baler72x30: {
    src: "/images/bandit/vertical-baler-72x30.png",
    alt: "Green 72 by 30 inch wide-mouth vertical baler next to a wire-tied cardboard bale on a pallet",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  horizontalAutotie: {
    src: "/images/bandit/horizontal-auto-tie-baler.jpg",
    alt: "Dark forest-green horizontal auto-tie baler ejecting a five-wire OCC bale beside a matching floor bale",
    width: 1280,
    height: 720,
    aspect: "16/9" as const,
  },
  singleLoopBundle: {
    src: "/images/bandit/single-loop-bundle-on-pallet.jpg",
    alt: "Single 125-count bundle of galvanized single-loop bale ties on a pallet",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  palletShipping: {
    src: "/images/bandit/single-loop-full-pallet-warehouse.jpg",
    alt: "Full pallet of stacked galvanized single-loop bale tie bundles in a warehouse",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  tiesFanned: {
    src: "/images/bandit/single-loop-ties-fanned-slate.jpg",
    alt: "Fanned cluster of matte-galvanized single-loop bale ties on dark charcoal slate",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  bouquetMacro: {
    src: "/images/bandit/single-loop-bouquet-macro-warehouse.jpg",
    alt: "Macro view of galvanized single-loop ends on stacked bale-tie coils",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  stumpShipping: {
    src: "/images/bandit/wire-pallet-stump-shipping.png",
    alt: "Pallet of galvanized bale-tie coils beside a black annealed stump wire spool in a warehouse",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  standStumpSpool: {
    src: "/images/bandit/stand-stump-wire-studio.png",
    alt: "Black annealed stand, stump, and stem wire spool on a steel carrier against a studio gray backdrop",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  boxWirePallet: {
    src: "/images/bandit/box-wire-black-annealed-pallet.jpg",
    alt: "Pallet of black annealed box wire cartons with a wire strand feeding from one carton",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  stumpSpoolHighTensile: {
    src: "/images/bandit/stump-spool-high-tensile.jpg",
    alt: "High tensile stump wire spool on a wooden pallet with a steel carrier stem",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
  stumpSpoolBlackAnnealed: {
    src: "/images/bandit/stump-spool-black-annealed.jpg",
    alt: "Black annealed stump wire spool on a wooden pallet with a steel carrier stem",
    width: 1152,
    height: 864,
    aspect: "4/3" as const,
  },
} as const;

/** Authentic product close-ups already in the repo. */
export const AUTHENTIC_IMAGES = {
  tieBundle: {
    src: BANDIT_PHOTOS.singleLoopBundle.src,
    alt: BANDIT_PHOTOS.singleLoopBundle.alt,
    width: BANDIT_PHOTOS.singleLoopBundle.width,
    height: BANDIT_PHOTOS.singleLoopBundle.height,
  },
  wrappedBundle: {
    src: BANDIT_PHOTOS.singleLoopBundle.src,
    alt: BANDIT_PHOTOS.singleLoopBundle.alt,
    width: BANDIT_PHOTOS.singleLoopBundle.width,
    height: BANDIT_PHOTOS.singleLoopBundle.height,
  },
  singleTie: {
    src: BANDIT_PHOTOS.tiesFanned.src,
    alt: BANDIT_PHOTOS.tiesFanned.alt,
    width: BANDIT_PHOTOS.tiesFanned.width,
    height: BANDIT_PHOTOS.tiesFanned.height,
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
  { id: ImageSlotId; src: string; alt: string; aspect: "4/3" | "16/9" }
> = {
  "baler-60x30": {
    id: "baler-60x30",
    src: BANDIT_PHOTOS.baler60x30.src,
    alt: BANDIT_PHOTOS.baler60x30.alt,
    aspect: "4/3",
  },
  "baler-72x30": {
    id: "baler-72x30",
    src: BANDIT_PHOTOS.baler72x30.src,
    alt: BANDIT_PHOTOS.baler72x30.alt,
    aspect: "4/3",
  },
  "horizontal-autotie-stump": {
    id: "horizontal-autotie-stump",
    src: BANDIT_PHOTOS.horizontalAutotie.src,
    alt: BANDIT_PHOTOS.horizontalAutotie.alt,
    aspect: "4/3",
  },
  "single-loop-anatomy": {
    id: "single-loop-anatomy",
    src: BANDIT_PHOTOS.tiesFanned.src,
    alt: BANDIT_PHOTOS.tiesFanned.alt,
    aspect: "4/3",
  },
  "pallet-freight": {
    id: "pallet-freight",
    src: BANDIT_PHOTOS.palletShipping.src,
    alt: BANDIT_PHOTOS.palletShipping.alt,
    aspect: "4/3",
  },
};
