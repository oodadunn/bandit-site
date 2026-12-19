import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import WireCatalog from "@/components/WireCatalog";
import ImageSlot from "@/components/ImageSlot";
import JsonLd from "@/components/JsonLd";
import FaqList from "@/components/FaqList";
import { BALER_SIZES, getBalerSize, matchTiesForBaler, type BalerSizeId } from "@/lib/baler-match";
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

export default async function BalerSizePage({ params }: { params: Promise<{ size: string }> }) {
  const { size } = await params;
  const baler = getBalerSize(size);
  if (!baler) notFound();
  const matches = matchTiesForBaler(baler.id as BalerSizeId);
  const faqs = [
    {
      q: `What size bale tie do I need for a ${baler.label} vertical baler?`,
      a: `For a standard ${baler.label.replace("×", " × ")} × 48 in bale, 14 ft single-loop ties are typical. Confirm with the baler manual or current bundle label.`,
    },
  ];

  return (
    <div className="bg-[#0A0A0A] py-16">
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
      <div className="container-site">
        <div className="grid lg:grid-cols-2 gap-8 items-center mb-10">
          <div>
            <div className="badge-green mb-4">{baler.label} vertical baler</div>
            <h1 className="text-4xl font-black text-white mb-3">{baler.title}</h1>
            <p className="text-gray-400 mb-3">{baler.summary}</p>
            <p className="text-sm text-gray-500">{baler.notes}</p>
          </div>
          <ImageSlot slot={baler.imageSlot} />
        </div>
        <p className="text-sm text-gray-400 mb-6">
          Typical single-loop tie length for a {baler.label} vertical baler is 14 ft for a 48 in high × 30 in deep bale. {matches.length} likely matches are listed below.
        </p>
        <WireCatalog skus={matches} />
        <div className="mt-10">
          <FaqList faqs={faqs} />
        </div>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/resources/how-to-measure-baling-wire" className="btn-primary">Measure tie length</Link>
          <Link href="/wire/order" className="btn-ghost-green">Browse the full catalog</Link>
        </div>
      </div>
    </div>
  );
}
