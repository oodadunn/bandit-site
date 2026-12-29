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
  it("keeps the live homepage hero JPEG, alt text, and light scrim", () => {
    assert.equal(BANDIT_PHOTOS.hero.src, "/images/bandit/hero-baler-wire-editorial.jpg");
    assert.equal(
      BANDIT_PHOTOS.hero.alt,
      "Five-wire vertical-baler OCC bale with galvanized single-loop ties in a bright warehouse"
    );
    assert.equal(BANDIT_PHOTOS.hero.width, 1280);
    assert.equal(BANDIT_PHOTOS.hero.height, 720);
    assert.equal(existsSync(publicFile(BANDIT_PHOTOS.hero.src)), true);
    assert.equal(EMAIL_IMAGE_FALLBACK.src, "https://www.banditwire.com/images/bandit/hero-baler-wire-editorial.jpg");
    assert.equal(EMAIL_IMAGE_FALLBACK.alt, "Bandit Wire bale ties and a wire-tied cardboard bale");
    const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    assert.match(home, /via-\[var\(--bg-primary\)\]\/88/);
    assert.match(home, /object-\[72%_center\]/);
    assert.doesNotMatch(home, /from-black\/80/);
  });

  it("shows three homepage shop-by-baler cards", () => {
    const home = readFileSync(new URL("../app/page.tsx", import.meta.url), "utf8");
    assert.match(home, /grid-cols-1 md:grid-cols-3/);
    assert.match(home, /href: "\/wire\/by-baler"/);
    assert.match(home, /href: "\/wire\/stump"/);
    assert.match(home, /href: "\/wire\/find-my-wire"/);
    assert.match(home, /BANDIT_PHOTOS\.baler60x30/);
    assert.match(home, /BANDIT_PHOTOS\.horizontalAutotie/);
    assert.match(home, /BANDIT_PHOTOS\.singleLoopBundle/);
    assert.doesNotMatch(home, /href: "\/wire\/by-baler\/60x30"/);
    assert.doesNotMatch(home, /href: "\/wire\/by-baler\/72x30"/);
  });

  it("wires the approved dark vertical baler JPEG into the 60x30 slot", () => {
    assert.equal(BANDIT_PHOTOS.baler60x30.src, "/images/bandit/vertical-baler-60x30.jpg");
    assert.equal(
      BANDIT_PHOTOS.baler60x30.alt,
      "Dark forest-green 60 by 30 inch vertical downstroke baler with two pallet-free five-wire OCC cardboard bales in a charcoal warehouse"
    );
    assert.equal(BANDIT_PHOTOS.baler60x30.width, 1280);
    assert.equal(BANDIT_PHOTOS.baler60x30.height, 720);
    assert.equal(IMAGE_SLOTS["baler-60x30"].src, BANDIT_PHOTOS.baler60x30.src);
    assert.equal(IMAGE_SLOTS["baler-60x30"].alt, BANDIT_PHOTOS.baler60x30.alt);
    assert.equal(existsSync(publicFile(BANDIT_PHOTOS.baler60x30.src)), true);
  });

  it("wires the approved horizontal auto-tie JPEG into catalog slots", () => {
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.src, "/images/bandit/horizontal-auto-tie-baler.jpg");
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.width, 1280);
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.height, 720);
    assert.equal(BANDIT_PHOTOS.horizontalAutotie.aspect, "16/9");
    assert.equal(IMAGE_SLOTS["horizontal-autotie-stump"].src, BANDIT_PHOTOS.horizontalAutotie.src);
    assert.equal(IMAGE_SLOTS["horizontal-autotie-stump"].aspect, "4/3");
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

  it("uses the approved studio spool photo on stand / stump / stem pages", () => {
    assert.equal(BANDIT_PHOTOS.standStumpSpool.src, "/images/bandit/stand-stump-wire-studio.png");
    assert.equal(BANDIT_PHOTOS.standStumpSpool.width, 1152);
    assert.equal(BANDIT_PHOTOS.standStumpSpool.height, 864);
    assert.equal(existsSync(publicFile(BANDIT_PHOTOS.standStumpSpool.src)), true);

    const spoolPages = [
      "../app/wire/products/[sku]/page.tsx",
      "../app/wire/stump/page.tsx",
      "../app/quote/page.tsx",
      "../app/wire/page.tsx",
    ];
    for (const page of spoolPages) {
      const source = readFileSync(new URL(page, import.meta.url), "utf8");
      assert.match(source, /BANDIT_PHOTOS\.standStumpSpool/);
    }

    const productPage = readFileSync(new URL("../app/wire/products/[sku]/page.tsx", import.meta.url), "utf8");
    assert.match(productPage, /spool \? BANDIT_PHOTOS\.standStumpSpool : BANDIT_PHOTOS\.horizontalAutotie/);
  });

  it("wires the approved stump and box product photos into the catalog cards", () => {
    assert.equal(BANDIT_PHOTOS.boxWirePallet.src, "/images/bandit/box-wire-black-annealed-pallet.jpg");
    assert.equal(BANDIT_PHOTOS.stumpSpoolHighTensile.src, "/images/bandit/stump-spool-high-tensile.jpg");
    assert.equal(BANDIT_PHOTOS.stumpSpoolBlackAnnealed.src, "/images/bandit/stump-spool-black-annealed.jpg");
    assert.equal(BANDIT_PHOTOS.boxWirePallet.width, 1152);
    assert.equal(BANDIT_PHOTOS.boxWirePallet.height, 864);
    assert.equal(BANDIT_PHOTOS.stumpSpoolHighTensile.width, 1152);
    assert.equal(BANDIT_PHOTOS.stumpSpoolHighTensile.height, 864);
    assert.equal(BANDIT_PHOTOS.stumpSpoolBlackAnnealed.width, 1152);
    assert.equal(BANDIT_PHOTOS.stumpSpoolBlackAnnealed.height, 864);
    for (const src of [
      BANDIT_PHOTOS.boxWirePallet.src,
      BANDIT_PHOTOS.stumpSpoolHighTensile.src,
      BANDIT_PHOTOS.stumpSpoolBlackAnnealed.src,
    ]) {
      assert.equal(existsSync(publicFile(src)), true);
    }
    const cards = readFileSync(new URL("../components/HorizontalCatalogCards.tsx", import.meta.url), "utf8");
    assert.match(cards, /BANDIT_PHOTOS\.boxWirePallet/);
    assert.match(cards, /BANDIT_PHOTOS\.stumpSpoolHighTensile/);
    assert.match(cards, /BANDIT_PHOTOS\.stumpSpoolBlackAnnealed/);
    assert.match(cards, /sm:grid-cols-\[minmax\(0,1fr\)_minmax\(10\.5rem,42%\)\]/);
    assert.match(cards, /BoxWireIcon/);
    assert.match(cards, /StumpWireIcon/);
    assert.match(cards, /WireGaugeIndicator/);
  });

  it("does not leave catalog pages pointing at retired baler PNGs", () => {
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
      assert.doesNotMatch(source, /vertical-baler-60x30\.png/);
    }
  });
});
