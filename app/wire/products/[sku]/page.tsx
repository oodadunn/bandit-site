import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SiteImage from "@/components/SiteImage";
import JsonLd from "@/components/JsonLd";
import { getWireSku, WIRE_CATALOG } from "@/lib/wire-catalog";
import { MIN_BUNDLES_PER_SKU, retailQuoteForSku } from "@/lib/pricing";
import ProductOrderPanel from "@/components/ProductOrderPanel";
import { AUTHENTIC_IMAGES } from "@/lib/images";
import { BRAND } from "@/lib/brand";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { ensurePublishedRetailRates } from "@/lib/published-retail";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return WIRE_CATALOG.map((p) => ({ sku: p.sku }));
}

export async function generateMetadata({ params }: { params: Promise<{ sku: string }> }): Promise<Metadata> {
  const { sku } = await params;
  const product = getWireSku(sku);
  if (!product) return { title: "Wire SKU not found" };
  return {
    title: `${product.lengthLabel} × ${product.gaugeLabel} ga Galvanized Single-Loop Bale Ties (${product.tiesPerBundle}/bundle)`,
    description: `${product.tiesPerBundle} galvanized single-loop ties per bundle, ${product.weightLb} lb, ${product.packaging}.`,
    alternates: { canonical: `/wire/products/${product.sku}` },
  };
}

export default async function WireProductPage({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const product = getWireSku(sku);
  if (!product) notFound();

  await ensurePublishedRetailRates();
  const quote = retailQuoteForSku(product, 1);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: `${product.lengthLabel} × ${product.gaugeLabel} ga galvanized single-loop bale ties (${product.tiesPerBundle} per bundle)`,
    sku: product.sku,
    brand: { "@type": "Brand", name: BRAND.name },
    material: "Galvanized steel",
    image: `${BRAND.siteUrl}${AUTHENTIC_IMAGES.wrappedBundle.src}`,
    description: `${product.tiesPerBundle} galvanized single-loop bale ties, ${product.lengthLabel}, ${product.gaugeLabel} gauge.`,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: ((quote.fullPalletUnitCents ?? quote.underPalletUnitCents) / 100).toFixed(2),
      highPrice: (quote.underPalletUnitCents / 100).toFixed(2),
      offerCount: product.bundlesPerGaylord == null ? 1 : 2,
      availability: "https://schema.org/InStock",
    },
    additionalProperty: [
      { "@type": "PropertyValue", name: "Gauge", value: product.gaugeLabel },
      { "@type": "PropertyValue", name: "Length", value: String(product.lengthFt), unitText: "ft" },
      { "@type": "PropertyValue", name: "Ties per bundle", value: String(product.tiesPerBundle) },
      { "@type": "PropertyValue", name: "Bundle weight", value: String(product.weightLb), unitCode: "LBR" },
      { "@type": "PropertyValue", name: "Bundles per gaylord", value: product.bundlesPerGaylord == null ? "Straight bundle" : String(product.bundlesPerGaylord) },
      { "@type": "PropertyValue", name: "Finish", value: "Galvanized" },
      { "@type": "PropertyValue", name: "Loop type", value: "Single loop" },
    ],
  };

  return (
    <div className="bg-[#0A0A0A] py-16">
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Catalog", path: "/wire/order" }, { name: product.sku, path: `/wire/products/${product.sku}` }])} />
      <div className="container-site grid lg:grid-cols-2 gap-10 items-start">
        <div className="space-y-4">
          <SiteImage {...AUTHENTIC_IMAGES.wrappedBundle} className="rounded-xl" />
          <SiteImage {...AUTHENTIC_IMAGES.singleTie} className="rounded-xl max-w-[220px] mx-auto" />
        </div>
        <div>
          <div className="badge-green mb-4">Galvanized single-loop bale tie</div>
          <h1 className="text-4xl font-black text-white mb-2">
            {product.gaugeLabel} gauge. {product.lengthLabel}.
          </h1>
          <p className="text-gray-400 mb-6">
            {product.tiesPerBundle} pre-cut ties per bundle · SKU {product.sku}
          </p>
          <dl className="grid grid-cols-2 gap-4 mb-8">
            {[
              ["Gauge", `${product.gaugeLabel} ga`],
              ["Length", product.lengthLabel],
              ["Ties per bundle", String(product.tiesPerBundle)],
              ["Weight per bundle", `${product.weightLb} lb`],
              ["Gaylord / pallet", product.packaging],
              ["Minimum per size", `${MIN_BUNDLES_PER_SKU} bundles`],
            ].map(([k, v]) => (
              <div key={k} className="card-dark py-4">
                <dt className="text-xs text-gray-500 uppercase tracking-wider">{k}</dt>
                <dd className="text-white font-semibold mt-1">{v}</dd>
              </div>
            ))}
          </dl>
          <ProductOrderPanel product={product} />
        </div>
      </div>
    </div>
  );
}
