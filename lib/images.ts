/** Editorial Bandit Wire photography served from /public/images/bandit. */
export const BANDIT_PHOTOS = {
  hero: {
    src: "/images/bandit/hero-baler-wire-editorial.png",
    alt: "Green vertical baler beside two wire-tied cardboard bales on pallets in a bright warehouse",
    width: 1280,
    height: 720,
  },
  baler60x30: {
    src: "/images/bandit/vertical-baler-60x30.png",
    alt: "Dark gray 60 by 30 inch vertical downstroke baler in a clean warehouse",
    width: 1152,
    height: 864,
  },
  baler72x30: {
    src: "/images/bandit/vertical-baler-72x30.png",
    alt: "Green 72 by 30 inch wide-mouth vertical baler next to a wire-tied cardboard bale on a pallet",
    width: 1152,
    height: 864,
  },
  horizontalAutotie: {
    src: "/images/bandit/horizontal-autotie-baler.png",
    alt: "Horizontal auto-tie baler ejecting a long cardboard bale secured with wire",
    width: 1152,
    height: 864,
  },
  singleLoopBundle: {
    src: "/images/bandit/single-loop-wire-bundle.png",
    alt: "Coil of galvanized single-loop bale ties with formed loops on a concrete surface",
    width: 1152,
    height: 864,
  },
  palletShipping: {
    src: "/images/bandit/wire-pallet-stump-shipping.png",
    alt: "Pallet of galvanized bale-tie coils beside a black annealed stump wire spool in a warehouse",
    width: 1152,
    height: 864,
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
    src: BANDIT_PHOTOS.singleLoopBundle.src,
    alt: BANDIT_PHOTOS.singleLoopBundle.alt,
    aspect: "4/3",
  },
  "pallet-freight": {
    id: "pallet-freight",
    src: BANDIT_PHOTOS.palletShipping.src,
    alt: BANDIT_PHOTOS.palletShipping.alt,
    aspect: "4/3",
  },
};
