import type { Metadata } from "next";
import CostPerBaleCalculator from "@/components/CostPerBaleCalculator";
import SeoPageShell from "@/components/SeoPageShell";
import { webApplicationJsonLd } from "@/lib/jsonld";
import { retailQuoteForSku } from "@/lib/pricing";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { getSeoPage } from "@/lib/seo-pages";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

const page = getSeoPage("/tools/baling-wire-cost-per-bale")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export const dynamic = "force-dynamic";

export default async function CostPerBalePage() {
  await ensurePublishedRetailRates();
  const skus = WIRE_CATALOG.map((product) => {
    const quote = retailQuoteForSku(product, 1);
    return {
      sku: product.sku,
      name: product.name,
      gaugeLabel: product.gaugeLabel,
      lengthLabel: product.lengthLabel,
      tiesPerBundle: product.tiesPerBundle,
      bundlesPerGaylord: product.bundlesPerGaylord,
      underPalletUnitCents: quote.underPalletUnitCents,
      fullPalletUnitCents: quote.fullPalletUnitCents,
    };
  });

  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Tools", path: "/tools/baling-wire-cost-per-bale" },
        { name: page.h1, path: page.path },
      ]}
      jsonLd={[
        webApplicationJsonLd({
          name: page.h1,
          description: page.description,
          path: page.path,
        }),
      ]}
    >
      <p>
        Cost per bale = ties per bale ÷ ties per bundle × published bundle price. The calculator uses the under-pallet bundle price until quantity reaches that SKU&apos;s gaylord count.
      </p>
      <CostPerBaleCalculator skus={skus} />
    </SeoPageShell>
  );
}
