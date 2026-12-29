import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import SeoPageShell from "@/components/SeoPageShell";
import SkuMatchTable from "@/components/SkuMatchTable";
import { parseGaugeSlug, PRIMARY_GAUGE_SPECS } from "@/lib/gauge-specs";
import { BANDIT_PHOTOS } from "@/lib/images";
import { collectionPageJsonLd } from "@/lib/jsonld";
import { getSeoPage } from "@/lib/seo-pages";
import { filterWireCatalog } from "@/lib/wire-catalog";
import { SingleLoopTieIcon } from "@/components/bandit-icons";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

export function generateStaticParams() {
  return PRIMARY_GAUGE_SPECS.map((spec) => ({ gauge: spec.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ gauge: string }> }): Promise<Metadata> {
  const { gauge } = await params;
  const spec = parseGaugeSlug(gauge);
  const page = spec ? getSeoPage(`/wire/gauge/${spec.slug}`) : undefined;
  if (!page) return { title: "Gauge not found" };
  return { title: page.title, description: page.description, alternates: { canonical: page.path } };
}

export default async function GaugeHubPage({ params }: { params: Promise<{ gauge: string }> }) {
  const { gauge } = await params;
  const spec = parseGaugeSlug(gauge);
  const page = spec ? getSeoPage(`/wire/gauge/${spec.slug}`) : undefined;
  if (!spec || !page) notFound();

  const products = filterWireCatalog({ gauge: spec.gauge }).sort(
    (a, b) => a.lengthFt - b.lengthFt || a.tiesPerBundle - b.tiesPerBundle
  );
  const lengths = [...new Set(products.map((p) => p.lengthLabel))];
  const counts = [...new Set(products.map((p) => p.tiesPerBundle))].sort((a, b) => a - b);
  const weights = products.map((p) => p.weightLb);

  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Catalog", path: "/wire/order" },
        { name: `${spec.gauge} gauge`, path: page.path },
      ]}
      jsonLd={[
        collectionPageJsonLd({
          name: page.h1,
          description: page.description,
          path: page.path,
          items: products.map((product) => ({ name: product.name, path: `/wire/products/${product.sku}` })),
        }),
      ]}
      wide
    >
      <CoverImage
        src={BANDIT_PHOTOS.tiesFanned.src}
        alt={BANDIT_PHOTOS.tiesFanned.alt}
        sizes="(min-width: 1024px) 60vw, 90vw"
        className="rounded-xl"
      />
      <p className="flex flex-wrap items-center gap-3 text-[var(--text-primary)]">
        <SingleLoopTieIcon size={24} className="text-[var(--text-secondary)]" />
        <WireGaugeIndicator gauge={spec.gauge} showDiameter />
      </p>
      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <caption className="sr-only">{spec.gauge} gauge reference specifications</caption>
          <tbody>
            {[
              ["Steel wire diameter", spec.diameterIn],
              ["Typical published break strength", `${spec.typicalBreakStrengthLb} (typical range, not a mill certificate)`],
              ["Catalog lengths", lengths.join(", ")],
              ["Bundle yield", `${counts.join(", ")} ties per bundle`],
              ["Bundle weights", `${Math.min(...weights)}–${Math.max(...weights)} lb`],
              ["SKU count", String(products.length)],
            ].map(([label, value]) => (
              <tr key={label} className="border-t border-white/5">
                <th scope="row" className="px-4 py-3 text-white text-left">{label}</th>
                <td className="px-4 py-3">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>{spec.typicalUse}</p>
      <p>
        Compare neighboring gauges on the{" "}
        <Link href="/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire" className="text-[var(--green-accent)] underline">
          11 vs 12 vs 13 vs 14 gauge guide
        </Link>
        . Half gauges and the full diameter table stay on the{" "}
        <Link href="/resources/wire-gauge-chart" className="text-[var(--green-accent)] underline">
          wire gauge chart
        </Link>
        .
      </p>
      <h2 className="text-2xl font-black text-white">{spec.gauge} gauge catalog SKUs</h2>
      <SkuMatchTable products={products} caption={`${spec.gauge} gauge single-loop SKUs`} />
    </SeoPageShell>
  );
}
