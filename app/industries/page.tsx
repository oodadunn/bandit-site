import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import SeoPageShell from "@/components/SeoPageShell";
import { BANDIT_PHOTOS } from "@/lib/images";
import { collectionPageJsonLd, industryServiceJsonLd } from "@/lib/jsonld";
import { getSeoPage, INDUSTRY_PAGES } from "@/lib/seo-pages";

const page = getSeoPage("/industries")!;

export const metadata: Metadata = {
  title: page.title,
  description: page.description,
  alternates: { canonical: page.path },
};

export default function IndustriesHubPage() {
  return (
    <SeoPageShell
      page={page}
      crumbs={[
        { name: "Home", path: "/" },
        { name: "Industries", path: "/industries" },
      ]}
      jsonLd={[
        collectionPageJsonLd({
          name: page.h1,
          description: page.description,
          path: page.path,
          items: INDUSTRY_PAGES.map((item) => ({ name: item.name, path: item.path })),
        }),
        industryServiceJsonLd({
          name: page.h1,
          description: page.description,
          path: page.path,
          serviceType: "Nationwide baling wire supply",
        }),
      ]}
    >
      <CoverImage
        src={BANDIT_PHOTOS.hero.src}
        alt={BANDIT_PHOTOS.hero.alt}
        sizes="(min-width: 1024px) 60vw, 90vw"
        className="rounded-xl"
      />
      <div className="grid md:grid-cols-2 gap-4">
        {INDUSTRY_PAGES.map((item) => {
          const detail = getSeoPage(item.path)!;
          return (
            <Link key={item.path} href={item.path} className="card-dark">
              <h2 className="text-white font-bold mb-2">{item.name}</h2>
              <p className="text-sm text-gray-400">{detail.directAnswer}</p>
            </Link>
          );
        })}
      </div>
    </SeoPageShell>
  );
}
