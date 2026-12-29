import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import { BoxWireCatalogCards } from "@/components/HorizontalCatalogCards";
import { BANDIT_PHOTOS } from "@/lib/images";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { HORIZONTAL_RETAIL_EFFECTIVE_LABEL } from "@/lib/horizontal-retail";

export const metadata: Metadata = {
  title: "Black Annealed Auto-Tie Box Wire — 50 lb & 100 lb Cartons",
  description:
    "10, 11, and 12 ga black annealed auto-tie box wire in 50 lb and 100 lb cartons. Order by carton or full skid. Published retail prices effective January 4, 2027, before freight.",
  alternates: { canonical: "/wire/box" },
};

export default function BoxWirePage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop Wire", path: "/wire" }, { name: "Box wire", path: "/wire/box" }])} />
      <div className="container-site space-y-10">
        <div className="grid lg:grid-cols-2 gap-8 items-center min-w-0">
          <div className="min-w-0">
            <p className="badge-green mb-4">Auto-Tie Box Wire</p>
            <h1 className="font-display text-4xl text-[var(--text-primary)] mb-4">Black annealed box wire cartons</h1>
            <p className="text-[var(--text-secondary)]">
              10 ga, 11 ga, and 12 ga black annealed auto-tie box wire ships in 50 lb or 100 lb cartons.
              Order by carton or full skid. Published prices are effective {HORIZONTAL_RETAIL_EFFECTIVE_LABEL}, before freight.
            </p>
            <p className="text-sm text-[var(--text-secondary)] mt-4">
              Running a two-ram or stem-fed auto-tie?{" "}
              <Link href="/wire/stump" className="text-[var(--green-accent)] underline">
                Shop stand / stump / stem spools
              </Link>
              .
            </p>
          </div>
          <CoverImage
            src={BANDIT_PHOTOS.horizontalAutotie.src}
            alt={BANDIT_PHOTOS.horizontalAutotie.alt}
            aspect={BANDIT_PHOTOS.horizontalAutotie.aspect}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
            priority
          />
        </div>
        <BoxWireCatalogCards />
      </div>
    </div>
  );
}
