import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import { OemTablesForBaler } from "@/components/OemCompatibilityTable";
import { StemWireCatalogCards } from "@/components/HorizontalCatalogCards";
import { BANDIT_PHOTOS } from "@/lib/images";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { HORIZONTAL_RETAIL_EFFECTIVE_LABEL } from "@/lib/horizontal-retail";
import { HorizontalAutoTieBalerIcon } from "@/components/bandit-icons";

export const metadata: Metadata = {
  title: "Stand, Stump & Tall Stem Wire Spools",
  description:
    "10 GA and 11 GA black annealed stand / stump / tall stem spools with published 1–11, 12, and 24-spool pricing, plus 11 GA and 12 GA high tensile spools quoted on request.",
  alternates: { canonical: "/wire/stump" },
};

export default function StumpWirePage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop Wire", path: "/wire" }, { name: "Stump wire", path: "/wire/stump" }])} />
      <div className="container-site space-y-10">
        <div className="grid lg:grid-cols-2 gap-8 items-center min-w-0">
          <div className="min-w-0">
            <p className="badge-green mb-4">Stand / Stump / Tall Stem Wire</p>
            <h1 className="font-display text-4xl text-[var(--text-primary)] mb-4 flex items-center gap-3">
              <HorizontalAutoTieBalerIcon size={32} className="text-[var(--text-secondary)]" />
              Horizontal auto-tie spools
            </h1>
            <p className="text-[var(--text-secondary)]">
              Continuous stand, stump, and tall stem wire for automatic horizontal balers, typically 10–12 ga.
              Order by spool count. Black annealed prices are effective {HORIZONTAL_RETAIL_EFFECTIVE_LABEL}.
              Galvanized high-tensile spools stay quote on request.
            </p>
            <p className="text-sm text-[var(--text-secondary)] mt-4">
              Need cartons instead?{" "}
              <Link href="/wire/box" className="text-[var(--green-accent)] underline">
                Shop auto-tie box wire
              </Link>
              .
            </p>
          </div>
          <CoverImage
            src={BANDIT_PHOTOS.standStumpSpool.src}
            alt={BANDIT_PHOTOS.standStumpSpool.alt}
            aspect={BANDIT_PHOTOS.standStumpSpool.aspect}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
            priority
          />
        </div>
        <OemTablesForBaler size="stump" />
        <StemWireCatalogCards />
      </div>
    </div>
  );
}
