import type { Metadata } from "next";
import Link from "next/link";
import SeoPageShell from "@/components/SeoPageShell";
import { PRIMARY_GAUGE_SPECS } from "@/lib/gauge-specs";
import { techArticleJsonLd } from "@/lib/jsonld";
import { getSeoPage } from "@/lib/seo-pages";
import { filterWireCatalog } from "@/lib/wire-catalog";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

const page = getSeoPage("/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function GaugeComparisonPage() {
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
          items: PRIMARY_GAUGE_SPECS.map((spec) => ({
            name: `${spec.gauge} gauge hub`,
            path: `/wire/gauge/${spec.slug}`,
          })),
        }),
      ]}
      wide
    >
      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <caption className="sr-only">Primary baling wire gauge comparison</caption>
          <thead>
            <tr className="bg-[#111] text-left text-gray-400">
              <th scope="col" className="px-4 py-3">Gauge</th>
              <th scope="col" className="px-4 py-3">Diameter</th>
              <th scope="col" className="px-4 py-3">Typical break strength</th>
              <th scope="col" className="px-4 py-3">Typical use</th>
              <th scope="col" className="px-4 py-3">Catalog SKUs</th>
            </tr>
          </thead>
          <tbody>
            {PRIMARY_GAUGE_SPECS.map((spec) => (
              <tr key={spec.gauge} className="border-t border-white/5">
                <th scope="row" className="px-4 py-3 text-white">
                  <Link href={`/wire/gauge/${spec.slug}`} className="text-[var(--green-accent)] underline inline-flex items-center gap-2">
                    <WireGaugeIndicator gauge={spec.gauge} />
                  </Link>
                </th>
                <td className="px-4 py-3">{spec.diameterIn}</td>
                <td className="px-4 py-3">{spec.typicalBreakStrengthLb}</td>
                <td className="px-4 py-3">{spec.typicalUse}</td>
                <td className="px-4 py-3">{filterWireCatalog({ gauge: spec.gauge }).length}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Break-strength figures are typical published ranges, not Bandit mill certificates. Confirm the baler manual or current bundle label before changing gauge.</p>
    </SeoPageShell>
  );
}
