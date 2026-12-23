import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { BANDIT_PHOTOS, IMAGE_SLOTS } from "../lib/images";
import { EMAIL_IMAGE_FALLBACK } from "../lib/email";

const PUBLIC = new URL("../public/", import.meta.url);

function publicFile(src: string) {
  return new URL(`.${src}`, PUBLIC);
}

describe("approved Bandit Wire photography", () => {
  it("serves the updated 16:9 homepage hero from the approved JPEG", () => {
    assert.equal(BANDIT_PHOTOS.hero.src, "/images/bandit/hero-baler-wire-editorial.jpg");
    assert.equal(BANDIT_PHOTOS.hero.width, 1280);
    assert.equal(BANDIT_PHOTOS.hero.height, 720);
    assert.equal(BANDIT_PHOTOS.hero.aspect, "16/9");
    assert.equal(existsSync(publicFile(BANDIT_PHOTOS.hero.src)), true);
    assert.match(EMAIL_IMAGE_FALLBACK.src, /hero-baler-wire-editorial\.jpg$/);
  });

  it("wires the approved horizontal auto-tie JPEG into catalog slots", () => {
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.src, "/images/bandit/horizontal-auto-tie-baler.jpg");
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.width, 1280);
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.height, 720);
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.aspect, "16/9");
    assert.equal(IMAGE_SLOTS["horizontal-autotie-stump"].src, BANDIT_PHOTOS.horizontalAutotie.src);
    assert.equal(IMAGE_SLOTS["horizontal-autotie-stump"].aspect, "16/9");
    assert.equal(existsSync(publicFile(BANDIT_PHOTOS.horizontalAutotie.src)), true);
  });

  it("keeps the four approved single-loop product images", () => {
    const approved = [
      BANDIT_PHOTOS.singleLoopBundle.src,
      BANDIT_PHOTOS.palletShipping.src,
      BANDIT_PHOTOS.tiesFanned.src,
      BANDIT_PHOTOS.bouquetMacro.src,
    ];
    assert.deepEqual(approved, [
      "/images/bandit/single-loop-bundle-on-pallet.jpg",
      "/images/bandit/single-loop-full-pallet-warehouse.jpg",
      "/images/bandit/single-loop-ties-fanned-slate.jpg",
      "/images/bandit/single-loop-bouquet-macro-warehouse.jpg",
    ]);
    for (const src of approved) {
      assert.equal(existsSync(publicFile(src)), true);
    }
  });

  it("does not leave catalog pages pointing at the retired horizontal PNG", () => {
    const pages = [
      "../app/page.tsx",
      "../app/wire/page.tsx",
      "../app/wire/stump/page.tsx",
      "../app/quote/page.tsx",
      "../app/resources/wire-by-baler-type/page.tsx",
      "../components/FindMyWireSelector.tsx",
      "../lib/images.ts",
    ];
    for (const page of pages) {
      const source = readFileSync(new URL(page, import.meta.url), "utf8");
      assert.doesNotMatch(source, /horizontal-autotie-baler\.png/);
    }
  });
});
