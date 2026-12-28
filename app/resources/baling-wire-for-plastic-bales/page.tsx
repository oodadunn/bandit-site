import type { Metadata } from "next";
import Link from "next/link";
import SeoPageShell from "@/components/SeoPageShell";
import SkuMatchTable from "@/components/SkuMatchTable";
import { techArticleJsonLd } from "@/lib/jsonld";
import { getSeoPage } from "@/lib/seo-pages";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

const page = getSeoPage("/resources/baling-wire-for-plastic-bales")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function PlasticBalesGuidePage() {
  const products = WIRE_CATALOG.filter((product) => (product.gauge === 12 || product.gauge === 13) && product.lengthFt >= 14).slice(0, 16);
  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Guides", path: "/resources" },
        { name: page.h1, path: page.path },
      ]}
      jsonLd={[
        techArticleJsonLd({
          headline: page.h1,
          description: page.description,
          path: page.path,
          items: products.map((product) => ({ name: product.name, path: `/wire/products/${product.sku}` })),
        }),
      ]}
      wide
    >
      <ol className="list-decimal pl-5 space-y-2">
        <li>Identify whether the baler is manual-tie, single-ram auto-tie, or two-ram.</li>
        <li>Measure the finished plastic bale after it has rebounded.</li>
        <li>Calculate length = 2 × height + 2 × depth + 12–18 inches, then round up to a catalog length.</li>
        <li>Start with 13 ga or 12 ga on vertical plastic bales unless the OEM specifies otherwise.</li>
        <li>Use every tie slot and wrap in one direction only.</li>
      </ol>
      <p>
        Two-ram plastic lines should quote{" "}
        <Link href="/wire/stump" className="text-[var(--green-accent)] underline">stump / carrier wire</Link>
        . Grocery OCC programs usually stay on the{" "}
        <Link href="/wire/gauge/14-gauge" className="text-[var(--green-accent)] underline">14 gauge hub</Link>.
      </p>
      <h2 className="text-2xl font-black text-white">Example 12 ga and 13 ga SKUs, 14 ft and longer</h2>
      <SkuMatchTable products={products} caption="Plastic-bale example SKUs" />
    </SeoPageShell>
  );
}
