import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { resolveBanditSku } from "@/lib/bandit-sku";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import { getBoxWire, getStumpSpool, getWireSku } from "@/lib/wire-catalog";
import { MIN_BUNDLES_PER_SKU, retailQuoteForSku } from "@/lib/pricing";
import ProductOrderPanel from "@/components/ProductOrderPanel";
import HorizontalRetailPrice from "@/components/HorizontalRetailPrice";
import { horizontalRetailQuote } from "@/lib/horizontal-retail";
import { BANDIT_PHOTOS } from "@/lib/images";
import { BRAND } from "@/lib/brand";
import { breadcrumbJsonLd, productOfferJsonLd } from "@/lib/jsonld";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { gaugeHubPath } from "@/lib/gauge-specs";
import { oemBrandPathsForSku } from "@/lib/oem-brand";
import Link from "next/link";
import { SingleLoopTieIcon } from "@/components/bandit-icons";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ sku: string }> }): Promise<Metadata> {
  const { sku } = await params;
  const canonical = resolveBanditSku(sku);
  if (canonical && canonical !== sku) redirect(`/wire/products/${canonical}`);
  const product = getWireSku(sku);
  const box = getBoxWire(sku);
  const spool = getStumpSpool(sku);
  if (box) {
    return {
      title: `${box.name} (${box.id})`,
      description: `${box.gauge} ga black annealed auto-tie box wire, ${box.weightLb} lb carton, ${box.cartonsPerSkid} cartons per skid.`,
      alternates: { canonical: `/wire/products/${box.id}` },
    };
  }
  if (spool) {
    return {
      title: `${spool.name} (${spool.id})`,
      description: `${spool.gauge} ga ${spool.finish} stand / stump / stem spool, about ${spool.weightLb.toLocaleString()} lb.`,
      alternates: { canonical: `/wire/products/${spool.id}` },
    };
  }
  if (!product) return { title: "Wire SKU not found" };
  return {
    title: `${product.lengthLabel} × ${product.gaugeLabel} ga Galvanized Single-Loop Bale Ties (${product.tiesPerBundle}/bundle)`,
    description: `${product.tiesPerBundle} galvanized single-loop ties per bundle, ${product.weightLb} lb, ${product.packaging}.`,
    alternates: { canonical: `/wire/products/${product.sku}` },
  };
}

export default async function WireProductPage({ params }: { params: Promise<{ sku: string }> }) {
  const { sku } = await params;
  const canonical = resolveBanditSku(sku);
  if (canonical && canonical !== sku) redirect(`/wire/products/${canonical}`);
  const product = getWireSku(sku);
  const box = getBoxWire(sku);
  const spool = getStumpSpool(sku);
  if (box || spool) {
    await ensurePublishedRetailRates();
    const horizontal = horizontalRetailQuote((box ?? spool)!.id, 1);
    const name = box?.name ?? spool!.name;
    const id = box?.id ?? spool!.id;
    const quoteHref = box
      ? `/quote?service=box&sku=${id}&qty=1`
      : `/quote?service=stump&sku=${id}&qty=1`;
    const photo = spool ? BANDIT_PHOTOS.standStumpSpool : BANDIT_PHOTOS.horizontalAutotie;
    return (
      <div className="bg-[var(--bg-primary)] py-16">
        <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Catalog", path: "/wire/order" }, { name: id, path: `/wire/products/${id}` }])} />
        <div className="container-site grid lg:grid-cols-2 gap-10 items-start min-w-0">
          <CoverImage
            src={photo.src}
            alt={photo.alt}
            aspect={photo.aspect}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
            priority
          />
          <div>
            <div className="badge-green mb-4">{box ? "Auto-tie box wire" : "Stand / stump / stem spool"}</div>
            <h1 className="font-display text-4xl text-[var(--text-primary)] mb-2">{name}</h1>
            <p className="text-gray-400 mb-6">SKU {id}</p>
            <dl className="grid grid-cols-2 gap-4 mb-8">
              {(box
                ? [
                    ["Gauge", `${box.gauge} ga`],
                    ["Finish", box.finish],
                    ["Carton weight", `${box.weightLb} lb`],
                    ["Cartons / skid", String(box.cartonsPerSkid)],
                    ["Order unit", "Carton or full skid"],
                  ]
                : [
                    ["Gauge", `${spool!.gauge} ga`],
                    ["Finish", spool!.finish],
                    ["Spool weight", `about ${spool!.weightLb.toLocaleString()} lb`],
                    ["Order unit", "Spool count"],
                    ["Tiers", spool!.finish === "Black Annealed" ? "1–11, 12, or 24 spools" : "Quote on request"],
                  ]
              ).map(([k, v]) => (
                <div key={k} className="card-dark py-4">
                  <dt className="text-xs text-gray-500 uppercase tracking-wider">{k}</dt>
                  <dd className="text-white font-semibold mt-1">{v}</dd>
                </div>
              ))}
            </dl>
            <HorizontalRetailPrice sku={id} />
            {horizontal?.quoteOnRequest ? (
              <p className="text-sm text-[var(--text-secondary)] mt-4">{horizontal.freightNote}</p>
            ) : null}
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href={quoteHref} className="btn-primary">
                Request a delivered quote
              </Link>
              {box && (
                <Link href={`/quote?service=box&sku=${id}&qty=${box.cartonsPerSkid}`} className="btn-ghost-green">
                  Quote a full skid
                </Link>
              )}
              {spool?.finish === "Black Annealed" && (
                <>
                  <Link href={`/quote?service=stump&sku=${id}&qty=12`} className="btn-ghost-green">
                    Quote 12 spools
                  </Link>
                  <Link href={`/quote?service=stump&sku=${id}&qty=24`} className="btn-ghost-green">
                    Quote 24-spool truckload
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }
  if (!product) notFound();

  await ensurePublishedRetailRates();
  const quote = retailQuoteForSku(product, 1);
  const jsonLd = {
    ...productOfferJsonLd({
      name: `${product.lengthLabel} × ${product.gaugeLabel} ga galvanized single-loop bale ties (${product.tiesPerBundle} per bundle)`,
      sku: product.sku,
      description: `${product.tiesPerBundle} galvanized single-loop bale ties, ${product.lengthLabel}, ${product.gaugeLabel} gauge. Published prices are per bundle and per full pallet, before freight.`,
      image: BANDIT_PHOTOS.singleLoopBundle.src,
      url: `${BRAND.siteUrl}/wire/products/${product.sku}`,
      bundlePrice: (quote.underPalletUnitCents / 100).toFixed(2),
      palletPrice: quote.fullPalletUnitCents != null ? (quote.fullPalletUnitCents / 100).toFixed(2) : null,
      palletOfferCount: product.bundlesPerGaylord == null ? 1 : 2,
    }),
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
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={jsonLd} />
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Catalog", path: "/wire/order" }, { name: product.sku, path: `/wire/products/${product.sku}` }])} />
      <div className="container-site grid lg:grid-cols-2 gap-10 items-start min-w-0">
        <div className="space-y-4 min-w-0">
          <CoverImage
            src={BANDIT_PHOTOS.singleLoopBundle.src}
            alt={BANDIT_PHOTOS.singleLoopBundle.alt}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
            priority
          />
          <CoverImage
            src={BANDIT_PHOTOS.palletShipping.src}
            alt={BANDIT_PHOTOS.palletShipping.alt}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
          />
          <CoverImage
            src={BANDIT_PHOTOS.tiesFanned.src}
            alt={BANDIT_PHOTOS.tiesFanned.alt}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
          />
          <CoverImage
            src={BANDIT_PHOTOS.bouquetMacro.src}
            alt={BANDIT_PHOTOS.bouquetMacro.alt}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
          />
        </div>
        <div>
          <div className="badge-green mb-4">Galvanized single-loop bale tie</div>
          <h1 className="font-display text-4xl text-[var(--text-primary)] mb-2 flex items-center gap-3">
            <SingleLoopTieIcon size={32} className="text-[var(--text-secondary)]" />
            {product.gaugeLabel} gauge. {product.lengthLabel}.
          </h1>
          <p className="text-gray-400 mb-6">
            {product.tiesPerBundle} pre-cut ties per bundle · SKU {product.sku}
          </p>
          <dl className="grid grid-cols-2 gap-4 mb-8">
            <div className="card-dark py-4">
              <dt className="text-xs text-gray-500 uppercase tracking-wider">Gauge</dt>
              <dd className="text-white font-semibold mt-1">
                <WireGaugeIndicator gauge={product.gauge} />
              </dd>
            </div>
            {[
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
          <div className="mt-8 space-y-3 text-sm text-gray-400">
            {gaugeHubPath(product.gauge) && (
              <p>
                Gauge hub:{" "}
                <Link href={gaugeHubPath(product.gauge)!} className="text-[var(--green-accent)] underline">
                  {product.gaugeLabel} gauge baling wire
                </Link>
              </p>
            )}
            {oemBrandPathsForSku(product.sku).length > 0 && (
              <p>
                Compatible baler pages:{" "}
                {oemBrandPathsForSku(product.sku).map((item, index) => (
                  <span key={item.href}>
                    {index > 0 ? " · " : ""}
                    <Link href={item.href} className="text-[var(--green-accent)] underline">
                      {item.label}
                    </Link>
                  </span>
                ))}
              </p>
            )}
            <p>
              <Link href="/tools/baling-wire-cost-per-bale" className="text-[var(--green-accent)] underline">
                Estimate cost per bale
              </Link>
              {" · "}
              <Link href="/delivery" className="text-[var(--green-accent)] underline">
                Delivery and freight
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
