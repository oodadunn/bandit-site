import { BRAND } from "./brand";

export function breadcrumbJsonLd(items: { name: string; path: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: `${BRAND.siteUrl}${item.path}`,
    })),
  };
}

export function faqJsonLd(faqs: { q: string; a: string }[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((faq) => ({
      "@type": "Question",
      name: faq.q,
      acceptedAnswer: { "@type": "Answer", text: faq.a },
    })),
  };
}

export function articleJsonLd(opts: {
  headline: string;
  description: string;
  path: string;
  datePublished?: string;
}) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: opts.headline,
    description: opts.description,
    datePublished: opts.datePublished ?? "2026-12-19",
    dateModified: "2026-12-19",
    author: { "@type": "Organization", name: BRAND.name, url: BRAND.siteUrl },
    publisher: { "@type": "Organization", name: BRAND.name, url: BRAND.siteUrl },
    mainEntityOfPage: `${BRAND.siteUrl}${opts.path}`,
  };
}

export function oemCompatibilityJsonLd(opts: {
  name: string;
  path: string;
  rows: { manufacturer: string; models: string; baleSize: string; baleWeight: string; recommendedWire: string }[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: opts.name,
    url: `${BRAND.siteUrl}${opts.path}`,
    numberOfItems: opts.rows.length,
    itemListElement: opts.rows.map((row, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: `${row.manufacturer} ${row.models}`,
      description: `${row.baleSize}; ${row.baleWeight}; ${row.recommendedWire}; ties wrap in one direction only`,
    })),
  };
}

export function howToJsonLd(opts: {
  name: string;
  description: string;
  steps: string[];
}) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: opts.name,
    description: opts.description,
    step: opts.steps.map((text, index) => ({
      "@type": "HowToStep",
      position: index + 1,
      text,
    })),
  };
}

export function productOfferJsonLd(opts: {
  name: string;
  sku: string;
  description: string;
  image: string;
  url: string;
  bundlePrice: string;
  palletPrice?: string | null;
  palletOfferCount?: number;
}) {
  const offers = [
    {
      "@type": "Offer",
      name: "Bundle price",
      priceCurrency: "USD",
      price: opts.bundlePrice,
      availability: "https://schema.org/InStock",
      url: opts.url,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: opts.bundlePrice,
        priceCurrency: "USD",
        unitText: "bundle",
      },
    },
  ];

  if (opts.palletPrice) {
    offers.push({
      "@type": "Offer",
      name: "Full pallet price",
      priceCurrency: "USD",
      price: opts.palletPrice,
      availability: "https://schema.org/InStock",
      url: opts.url,
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: opts.palletPrice,
        priceCurrency: "USD",
        unitText: "bundle at full-pallet quantity",
      },
    });
  }

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: opts.name,
    sku: opts.sku,
    brand: { "@type": "Brand", name: BRAND.name },
    material: "Galvanized steel",
    image: opts.image.startsWith("http") ? opts.image : `${BRAND.siteUrl}${opts.image}`,
    description: opts.description,
    url: opts.url,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "USD",
      lowPrice: opts.palletPrice ?? opts.bundlePrice,
      highPrice: opts.bundlePrice,
      offerCount: opts.palletOfferCount ?? (opts.palletPrice ? 2 : 1),
      availability: "https://schema.org/InStock",
      offers,
    },
  };
}
