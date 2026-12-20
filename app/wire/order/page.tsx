import type { Metadata } from "next";
import WireCatalog from "@/components/WireCatalog";
import WireQuoteBuilder from "@/components/WireQuoteBuilder";
import SkuSpecTables from "@/components/SkuSpecTables";
import QuickOrderBySku from "@/components/QuickOrderBySku";
import SiteImage from "@/components/SiteImage";
import JsonLd from "@/components/JsonLd";
import { WIRE_CATALOG } from "@/lib/wire-catalog";
import { AUTHENTIC_IMAGES } from "@/lib/images";
import { BRAND } from "@/lib/brand";
import { breadcrumbJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Single-Loop Galvanized Bale Ties — 118 SKUs",
  description: "Scan and filter galvanized single-loop bale ties by gauge, length, and ties per bundle. Published retail prices, bundle weights, and gaylord quantities included.",
  alternates: { canonical: "/wire/order" },
};

export default async function WireOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ sku?: string; qty?: string; gauge?: string; length?: string; count?: string }>;
}) {
  const params = await searchParams;
  const gauge = params.gauge ? Number(params.gauge) : null;
  const length = params.length ? Number(params.length) : null;
  const count = params.count ? Number(params.count) : null;
  const qty = params.qty ? Number(params.qty) : undefined;

  return (
    <div className="bg-[#0A0A0A] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop Wire", path: "/wire" }, { name: "Single-loop catalog", path: "/wire/order" }])} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          name: "Galvanized single-loop bale ties",
          url: `${BRAND.siteUrl}/wire/order`,
          mainEntity: {
            "@type": "ItemList",
            numberOfItems: WIRE_CATALOG.length,
            itemListElement: WIRE_CATALOG.map((p, index) => ({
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
            <div className="badge-green mb-4">Single-Loop Bale Ties</div>
            <h1 className="text-4xl font-black text-white mb-3">Galvanized single-loop catalog</h1>
            <p className="text-gray-400 max-w-2xl">
              All {WIRE_CATALOG.length} SKUs with gauge, length, ties per bundle, bundle weight, gaylord / pallet quantity, and published bundle and full-pallet prices. Wire prices are before freight.
            </p>
          </div>
          <SiteImage {...AUTHENTIC_IMAGES.tieBundle} className="rounded-xl" priority />
        </div>
        <div className="mb-12">
          <QuickOrderBySku />
        </div>
        <div className="mb-16">
          <SkuSpecTables />
        </div>
        <h2 className="text-2xl font-black text-white mb-4">Filter the catalog</h2>
        <WireCatalog
          initialGauge={Number.isFinite(gauge) ? gauge : null}
          initialLength={Number.isFinite(length) ? length : null}
          initialCount={Number.isFinite(count) ? count : null}
        />
        <div className="mt-16" id="order-builder">
          <h2 className="text-2xl font-black text-white mb-4">Checkout or request a quote</h2>
          <WireQuoteBuilder initialSku={params.sku} initialQty={Number.isFinite(qty) ? qty : undefined} />
        </div>
      </div>
    </div>
  );
}
