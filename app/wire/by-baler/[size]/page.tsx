import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import WireCatalog from "@/components/WireCatalog";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import FaqList from "@/components/FaqList";
import { OemTablesForBaler } from "@/components/OemCompatibilityTable";
import { BALER_SIZES, getBalerSize, matchTiesForBaler, type BalerSizeId } from "@/lib/baler-match";
import { BALER_WIRE_PRESETS } from "@/lib/wire-selector";
import { BANDIT_PHOTOS } from "@/lib/images";
import { BRAND } from "@/lib/brand";
import { breadcrumbJsonLd, faqJsonLd } from "@/lib/jsonld";

export function generateStaticParams() {
  return BALER_SIZES.map((b) => ({ size: b.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ size: string }> }): Promise<Metadata> {
  const { size } = await params;
  const baler = getBalerSize(size);
  if (!baler) return { title: "Baler size not found" };
  return {
    title: `${baler.label} Vertical Baler Wire`,
    description: baler.summary,
    alternates: { canonical: `/wire/by-baler/${baler.id}` },
  };
}

const PHOTOS = {
  "60x30": BANDIT_PHOTOS.baler60x30,
  "72x30": BANDIT_PHOTOS.baler72x30,
} as const;

export default async function BalerSizePage({ params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const baler = getBalerSize(size);
  if (!baler) notFound();
  const matches = matchTiesForBaler(baler.id as BalerSizeId);
  const photo = PHOTOS[baler.id];
  const orderPreset = BALER_WIRE_PRESETS.find((preset) =>
    baler.id === "60x30" ? preset.id === "60x30-standard" : preset.id === "72x30-heavy"
  );
  const faqs = [
    {
      q: `What size bale tie do I need for a ${baler.label} vertical baler?`,
      a: `For a standard ${baler.label.replace("×", " × ")} × 48 in bale, 14 ft single-loop ties are typical, usually ${baler.id === "72x30" ? "5–6" : "4–5"} ties per bale wrapped in one direction only. Confirm with the baler manual or current bundle label.`,
    },
  ];

  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Wire by baler size", path: "/wire/by-baler" }, { name: baler.title, path: `/wire/by-baler/${baler.id}` }])} />
      <JsonLd data={faqJsonLd(faqs)} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: baler.title,
          url: `${BRAND.siteUrl}/wire/by-baler/${baler.id}`,
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: matches.length,
            itemListElement: matches.map((p, index) => ({
              "@type": "ListItem",
              position: index + 1,
              url: `${BRAND.siteUrl}/wire/products/${p.sku}`,
              name: p.sku,
            })),
          },
        }}
      />
      <div className="container-site space-y-10">
        <div className="grid lg:grid-cols-2 gap-8 items-center min-w-0">
          <div className="min-w-0">
            <p className="badge-green mb-4">{baler.label} vertical baler</p>
            <h1 className="font-display text-4xl text-[var(--text-primary)] mb-3">{baler.title}</h1>
            <p className="text-[var(--text-secondary)] mb-3">{baler.summary}</p>
            <p className="text-sm text-[var(--text-tertiary)]">{baler.notes}</p>
          </div>
          <CoverImage
            src={photo.src}
            alt={photo.alt}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
            priority
          />
        </div>
        <p className="text-sm text-[var(--text-secondary)]">
          Typical single-loop tie length for a {baler.label} vertical baler is 14 ft for a 48 in high × 30 in deep bale, with {baler.id === "72x30" ? "5–6" : "4–5"} ties per bale wrapped in one direction only. {matches.length} likely matches are listed below.
        </p>
        <OemTablesForBaler size={baler.id} />
        <WireCatalog skus={matches} />
        <FaqList faqs={faqs} />
        <div className="flex flex-wrap gap-3">
          {orderPreset && (
            <Link
              href={`/wire/order?sku=${orderPreset.sku}&gauge=${orderPreset.gauge}&length=${orderPreset.lengthFt}`}
              className="btn-primary"
            >
              Order {orderPreset.detail} ties
            </Link>
          )}
          <Link href="/resources/how-to-measure-baling-wire" className="btn-secondary">Measure tie length</Link>
          <Link href="/wire/order" className="btn-ghost-green">Browse the full catalog</Link>
        </div>
      </div>
    </div>
  );
}
