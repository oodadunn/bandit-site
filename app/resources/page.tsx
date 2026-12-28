import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import { GUIDES } from "@/lib/education";
import { BANDIT_PHOTOS } from "@/lib/images";
import { breadcrumbJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Wire Guides — Measure, Gauge, Baler Type, and Delivery",
  description: "Educational guides for measuring bale ties, choosing gauge and finish, matching wire to baler type, and preparing for pallet delivery.",
  alternates: { canonical: "/resources" },
};

export default function ResourcesPage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/resources" }])} />
      <div className="container-site">
        <div className="grid lg:grid-cols-2 gap-10 items-center mb-12 min-w-0">
          <div className="min-w-0">
            <div className="badge-green mb-4">Guides</div>
            <h1 className="font-display text-4xl text-[var(--text-primary)] mb-4">Wire guides for buyers and operators</h1>
            <p className="text-[var(--text-secondary)]">
              Start with baler size, measure the bale, then match gauge, finish, and bundle counts. Every guide ends with a path back to the catalog.
            </p>
          </div>
          <CoverImage
            src={BANDIT_PHOTOS.singleLoopBundle.src}
            alt={BANDIT_PHOTOS.singleLoopBundle.alt}
            sizes="(min-width: 1024px) 40vw, 90vw"
            className="rounded-xl"
          />
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {GUIDES.map((g) => (
            <Link key={g.href} href={g.href} className="card-dark choice-tile group">
              <h2 className="text-[var(--text-primary)] font-bold mb-2">
                {g.title}
                <span className="card-arrow" aria-hidden>
                  →
                </span>
              </h2>
              <p className="text-sm text-[var(--text-secondary)]">{g.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
