import type { Metadata } from "next";
import WireCatalog from "@/components/WireCatalog";
import WireQuoteBuilder from "@/components/WireQuoteBuilder";
import SkuSpecTables from "@/components/SkuSpecTables";
import QuickOrderBySku from "@/components/QuickOrderBySku";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import Reveal from "@/components/Reveal";
import { WIRE_CATALOG, getWireSku } from "@/lib/wire-catalog";
import { BoxWireCatalogCards, StemWireCatalogCards } from "@/components/HorizontalCatalogCards";
import { BANDIT_PHOTOS } from "@/lib/images";
import { BRAND } from "@/lib/brand";
import { breadcrumbJsonLd, productOfferJsonLd } from "@/lib/jsonld";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { retailQuoteForSku } from "@/lib/pricing";
import { isDirectCheckoutEnabled } from "@/lib/direct-checkout";
import { SingleLoopTieIcon } from "@/components/bandit-icons";

export const metadata: Metadata = {
  title: "Order Baling Wire — Single-Loop Ties, Box Wire & Stem Spools",
  description: "Scan galvanized single-loop bale ties, black annealed auto-tie box wire by carton or skid, and stand / stump / stem spools by spool count. Published retail prices before freight.",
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
  await ensurePublishedRetailRates();
  const directCheckout = isDirectCheckoutEnabled();
  const featured = getWireSku(params.sku || "BW-SL-14GV-14F-125") ?? WIRE_CATALOG[0];
  const quote = retailQuoteForSku(featured, 1);

  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop Wire", path: "/wire" }, { name: "Single-loop catalog", path: "/wire/order" }])} />
      <JsonLd
        data={productOfferJsonLd({
          name: `${featured.lengthLabel} × ${featured.gaugeLabel} ga galvanized single-loop bale ties`,
          sku: featured.sku,
          description: `${featured.tiesPerBundle} galvanized single-loop bale ties per bundle. Published prices are per bundle and per full pallet, before freight.`,
          image: BANDIT_PHOTOS.singleLoopBundle.src,
          url: `${BRAND.siteUrl}/wire/products/${featured.sku}`,
          bundlePrice: (quote.underPalletUnitCents / 100).toFixed(2),
          palletPrice: quote.fullPalletUnitCents != null ? (quote.fullPalletUnitCents / 100).toFixed(2) : null,
        })}
      />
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
      <div className="container-site max-w-7xl">
        <div className="grid lg:grid-cols-2 gap-10 items-start mb-10 min-w-0">
          <Reveal>
            <div className="space-y-4 min-w-0">
              <CoverImage
                src={BANDIT_PHOTOS.singleLoopBundle.src}
                alt={BANDIT_PHOTOS.singleLoopBundle.alt}
                sizes="(min-width: 1024px) 46vw, 90vw"
                className="media-frame rounded-xl"
                priority
              />
              <CoverImage
                src={BANDIT_PHOTOS.palletShipping.src}
                alt={BANDIT_PHOTOS.palletShipping.alt}
                sizes="(min-width: 1024px) 46vw, 90vw"
                className="media-frame rounded-xl"
              />
              <CoverImage
                src={BANDIT_PHOTOS.tiesFanned.src}
                alt={BANDIT_PHOTOS.tiesFanned.alt}
                sizes="(min-width: 1024px) 46vw, 90vw"
                className="media-frame rounded-xl"
              />
            </div>
          </Reveal>
          <Reveal delay={80}>
            <div className="min-w-0 lg:sticky lg:top-24">
              <p className="badge-green mb-4">Shop and quote wire</p>
              <h1 className="font-display text-3xl sm:text-4xl text-[var(--text-primary)] mb-3 flex items-center gap-3">
                <SingleLoopTieIcon size={32} className="text-[var(--text-secondary)]" />
                Order single-loop ties, box wire, or stem spools
              </h1>
              <p className="text-[var(--text-secondary)] mb-6">
                Choose {WIRE_CATALOG.length} galvanized single-loop SKUs, 50 lb or 100 lb auto-tie box wire by carton or full skid, or stand / stump / stem spools by spool count. Published prices are before freight unless a 24-spool truckload is marked delivered. Choose quantities, one-time or recurring cadence, and optional tax-exemption details.{" "}
                {directCheckout
                  ? "Then checkout with card or ACH."
                  : "Wire ships via LTL freight. Request a delivered quote with your street address and whether you have a loading dock or need liftgate delivery, and we will confirm the freight-included total before you pay. Standard LTL liftgates commonly max out around 2,500 lb; dock-less buyers should order bundles or split a full pallet if needed."}
              </p>
            </div>
          </Reveal>
        </div>
        <div className="mb-12 min-w-0" id="order-builder">
          <WireQuoteBuilder
            initialSku={params.sku}
            initialQty={Number.isFinite(qty) ? qty : undefined}
            initialGauge={Number.isFinite(gauge) ? gauge : null}
            initialLength={Number.isFinite(length) ? length : null}
            initialCount={Number.isFinite(count) ? count : null}
            includeHorizontalWire
          />
        </div>
        <div className="mb-16 space-y-12">
          <BoxWireCatalogCards />
          <StemWireCatalogCards />
        </div>
        <div className="mb-12">
          <QuickOrderBySku />
        </div>
        <div className="mb-16">
          <SkuSpecTables />
        </div>
        <h2 className="font-display text-2xl text-[var(--text-primary)] mb-4">Filter the single-loop catalog</h2>
        <WireCatalog
          initialGauge={Number.isFinite(gauge) ? gauge : null}
          initialLength={Number.isFinite(length) ? length : null}
          initialCount={Number.isFinite(count) ? count : null}
        />
      </div>
    </div>
  );
}
