import { BRAND } from "./brand";

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${BRAND.siteUrl}/#organization`,
    name: BRAND.name,
    legalName: BRAND.legalName,
    description: BRAND.tagline,
    url: BRAND.siteUrl,
    telephone: BRAND.phoneTel,
    email: BRAND.email,
    areaServed: "United States",
    logo: `${BRAND.siteUrl}/bandit-circle.png`,
    address: {
      "@type": "PostalAddress",
      streetAddress: BRAND.streetAddress,
      addressLocality: BRAND.city,
      addressRegion: BRAND.region,
      postalCode: BRAND.postalCode,
      addressCountry: BRAND.country,
    },
    contactPoint: {
      "@type": "ContactPoint",
      telephone: BRAND.phoneTel,
      email: BRAND.email,
      contactType: "sales",
      areaServed: "US",
      availableLanguage: "English",
    },
  };
}

export function localBusinessJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "LocalBusiness",
    "@id": `${BRAND.siteUrl}/#localbusiness`,
    name: BRAND.legalName,
    image: `${BRAND.siteUrl}/bandit-circle.png`,
    url: BRAND.siteUrl,
    telephone: BRAND.phoneTel,
    email: BRAND.email,
    priceRange: "$$",
    address: {
      "@type": "PostalAddress",
      streetAddress: BRAND.streetAddress,
      addressLocality: BRAND.city,
      addressRegion: BRAND.region,
      postalCode: BRAND.postalCode,
      addressCountry: BRAND.country,
    },
    areaServed: "United States",
    parentOrganization: { "@id": `${BRAND.siteUrl}/#organization` },
  };
}

export function websiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: BRAND.name,
    url: BRAND.siteUrl,
    publisher: { "@id": `${BRAND.siteUrl}/#organization` },
  };
}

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
    dateModified: "2026-12-21",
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

export const CHOOSE_WIRE_HOWTO_STEPS = [
  "Identify the baler type: vertical manual-tie, horizontal closed-end, or horizontal auto-tie / two-ram.",
  "Measure finished bale height and depth. Vertical-tie length = 2 × bale height + 2 × bale depth + 12–18 inches.",
  "Match length to the chamber: standard 60×30 and 72×30 verticals typically use 14 ft ties; extra-deep 72×42 chambers typically need 15–16 ft ties.",
  "Choose gauge from the load: 14 ga for standard OCC, 13 ga for heavy OCC, and 13 ga or 12 ga for plastics, foam, or high-density loads.",
  "Tie standard vertical OCC bales with 4–5 single-loop strands, wrapping every strand in one direction only.",
  "Order single-loop wire by the bundle (5-bundle minimum) or full pallet. Horizontal box wire and auto-tie stump/stem wire are available by fast quote.",
];

export function chooseWireHowToJsonLd() {
  return howToJsonLd({
    name: "How to choose baling wire gauge and length",
    description:
      "Match single-loop bale ties to a vertical baler by measuring the bale, choosing gauge, and tying 4–5 strands in one direction only.",
    steps: CHOOSE_WIRE_HOWTO_STEPS,
  });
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
