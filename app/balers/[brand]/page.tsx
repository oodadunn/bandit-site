import type { Metadata } from "next";
import { notFound } from "next/navigation";
import CoverImage from "@/components/CoverImage";
import { OemHorizontalTable, OemVerticalTable } from "@/components/OemCompatibilityTable";
import SeoPageShell from "@/components/SeoPageShell";
import SkuMatchTable from "@/components/SkuMatchTable";
import { BANDIT_PHOTOS } from "@/lib/images";
import { BACE_V72HD_NOTE, MAX_PAK_BALE_SIZE_NOTE } from "@/lib/oem-compatibility";
import { oemHorizontalsForManufacturer, oemVerticalsForManufacturer, skusForOemRows } from "@/lib/oem-brand";
import { BALER_BRANDS, getBalerBrand, getSeoPage } from "@/lib/seo-pages";
import { techArticleJsonLd } from "@/lib/jsonld";

export function generateStaticParams() {
  return BALER_BRANDS.map((brand) => ({ brand: brand.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }): Promise<Metadata> {
  const { brand } = await params;
  const match = getBalerBrand(brand);
  const page = match ? getSeoPage(match.path) : undefined;
  if (!page) return { title: "Baler compatibility not found" };
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: page.path },
  };
}

export default async function BalerBrandPage({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  const match = getBalerBrand(brand);
  const page = match ? getSeoPage(match.path) : undefined;
  if (!match || !page) notFound();

  const verticals = oemVerticalsForManufacturer(match.manufacturer);
  const horizontals = oemHorizontalsForManufacturer(match.manufacturer);
  const skus = skusForOemRows(verticals);
  const photo = match.slug === "marathon" ? BANDIT_PHOTOS.horizontalAutotie : BANDIT_PHOTOS.baler60x30;

  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Balers", path: "/balers" },
        { name: match.manufacturer, path: page.path },
      ]}
      jsonLd={[
        techArticleJsonLd({
          headline: page.h1,
          description: page.description,
          path: page.path,
          items: skus.map((sku) => ({ name: sku.name, path: `/wire/products/${sku.sku}` })),
        }),
      ]}
      wide
    >
      <p className="text-sm border border-[var(--border-default)] rounded-lg px-4 py-3">
        Bandit Wire is not affiliated with, endorsed by, or sponsored by {match.manufacturer}. Compatibility notes use published OEM literature or general sizing from published bale dimensions. Confirm gauge and length with the baler manual or the label on the current bundle.
      </p>
      <CoverImage src={photo.src} alt={photo.alt} sizes="(min-width: 1024px) 60vw, 90vw" className="rounded-xl" />
      {match.manufacturer === "Max-Pak" && <p>{MAX_PAK_BALE_SIZE_NOTE}</p>}
      {match.manufacturer === "BACE" && <p>{BACE_V72HD_NOTE}</p>}
      {verticals.length > 0 && <OemVerticalTable title={`${match.manufacturer} vertical balers`} rows={verticals} />}
      {horizontals.length > 0 && (
        <OemHorizontalTable title={`${match.manufacturer} horizontal and two-ram balers`} rows={horizontals} />
      )}
      <h2 className="text-2xl font-black text-white">Matching catalog SKUs</h2>
      <p>These galvanized single-loop SKUs are the catalog matches listed on the {match.manufacturer} rows above. Horizontal box wire is ordered by carton or skid, and stem wire by spool count.</p>
      <SkuMatchTable products={skus} caption={`${match.manufacturer} matching single-loop SKUs`} />
    </SeoPageShell>
  );
}
