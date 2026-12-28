import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import SeoPageShell from "@/components/SeoPageShell";
import { BANDIT_PHOTOS } from "@/lib/images";
import { industryServiceJsonLd } from "@/lib/jsonld";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";
import { getSeoPage } from "@/lib/seo-pages";

const page = getSeoPage("/delivery")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function DeliveryPage() {
  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Delivery", path: "/delivery" },
      ]}
      jsonLd={[
        industryServiceJsonLd({
          name: page.h1,
          description: page.description,
          path: page.path,
          serviceType: "Nationwide LTL baling wire delivery",
        }),
      ]}
    >
      <CoverImage
        src={BANDIT_PHOTOS.palletShipping.src}
        alt={BANDIT_PHOTOS.palletShipping.alt}
        sizes="(min-width: 1024px) 60vw, 90vw"
        className="rounded-xl"
      />
      <h2 className="text-2xl font-black text-white">Order minimums</h2>
      <p>
        Single-loop wire is sold by the bundle with a {MIN_BUNDLES_PER_SKU}-bundle minimum per SKU, or by the full pallet when quantity reaches that SKU&apos;s gaylord count. Horizontal box wire and stump / carrier spools are quoted separately.
      </p>
      <h2 className="text-2xl font-black text-white">Bundles vs pallets</h2>
      <p>
        Bundle orders suit dock-less sites and smaller programs. Full-pallet pricing applies at the SKU&apos;s bundles-per-gaylord quantity. Each catalog row lists bundle weight and gaylord count so receiving can estimate unload weight.
      </p>
      <h2 className="text-2xl font-black text-white">Liftgate and receiving</h2>
      <p>
        Tell us whether the site has a dock-high door or a forklift that can unload a pallet. If not, a liftgate is usually required. Standard LTL liftgates commonly max out around 2,500 lb. The median Bandit Wire full pallet is about 2,450 lb, and many full pallets weigh about 2,400–3,300 lb, so dock-less buyers should order bundles, split the pallet, or confirm liftgate capacity.
      </p>
      <h2 className="text-2xl font-black text-white">Freight quotes</h2>
      <p>
        Published catalog prices are per bundle and per pallet, before freight. Request a freight-included quote with the receiving address, dock or liftgate needs, and receiving hours. Transit timing is confirmed on that quote.
      </p>
      <p>
        More receiving detail is on the{" "}
        <Link href="/resources/gaylord-pallet-delivery" className="text-[var(--green-accent)] underline">
          gaylord and pallet delivery guide
        </Link>
        .
      </p>
    </SeoPageShell>
  );
}
