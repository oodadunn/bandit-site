import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CoverImage from "@/components/CoverImage";
import SeoPageShell from "@/components/SeoPageShell";
import SkuMatchTable from "@/components/SkuMatchTable";
import { INDUSTRY_CONTENT } from "@/lib/industry-content";
import { BANDIT_PHOTOS } from "@/lib/images";
import { industryServiceJsonLd } from "@/lib/jsonld";
import { getIndustryPage, getSeoPage, INDUSTRY_PAGES } from "@/lib/seo-pages";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export function generateStaticParams() {
  return INDUSTRY_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const match = getIndustryPage(slug);
  const page = match ? getSeoPage(match.path) : undefined;
  if (!page) return { title: "Industry page not found" };
  return { title: page.title, description: page.description, alternates: { canonical: page.path } };
}

export default async function IndustryDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const match = getIndustryPage(slug);
  const page = match ? getSeoPage(match.path) : undefined;
  const content = match ? INDUSTRY_CONTENT[match.slug] : undefined;
  if (!match || !page || !content) notFound();

  const products = WIRE_CATALOG.filter(
    (product) => content.skuGauges.includes(product.gauge) && product.lengthFt === 14
  ).slice(0, 12);
  const photo =
    match.slug === "material-recovery-facilities" || match.slug === "scrap-and-plastics"
      ? BANDIT_PHOTOS.horizontalAutotie
      : BANDIT_PHOTOS.baler60x30;

  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Industries", path: "/industries" },
        { name: match.name, path: page.path },
      ]}
      jsonLd={[
        industryServiceJsonLd({
          name: page.h1,
          description: page.description,
          path: page.path,
          serviceType: `Baling wire supply for ${match.name.toLowerCase()}`,
        }),
      ]}
      wide
    >
      <CoverImage src={photo.src} alt={photo.alt} sizes="(min-width: 1024px) 60vw, 90vw" className="rounded-xl" />
      <h2 className="text-2xl font-black text-white">Materials this operation usually bales</h2>
      <ul className="list-disc pl-5 space-y-2">
        {content.materials.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2 className="text-2xl font-black text-white">Balers commonly used</h2>
      <ul className="list-disc pl-5 space-y-2">
        {content.balerNotes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2 className="text-2xl font-black text-white">Wire selection notes</h2>
      <ul className="list-disc pl-5 space-y-2">
        {content.wireNotes.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
      <h2 className="text-2xl font-black text-white">Example 14 ft catalog SKUs</h2>
      <p>These rows are catalog examples for the gauges this industry commonly uses. Confirm length from the finished bale.</p>
      <SkuMatchTable products={products} caption={`${match.name} example 14 ft SKUs`} />
    </SeoPageShell>
  );
}
