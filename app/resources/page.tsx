import type { Metadata } from "next";
import Link from "next/link";
import SiteImage from "@/components/SiteImage";
import JsonLd from "@/components/JsonLd";
import { GUIDES } from "@/lib/education";
import { AUTHENTIC_IMAGES } from "@/lib/images";
import { breadcrumbJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Wire Guides — Measure, Gauge, Baler Type, and Delivery",
  description: "Educational guides for measuring bale ties, choosing gauge and finish, matching wire to baler type, and preparing for pallet delivery.",
  alternates: { canonical: "/resources" },
};

export default function ResourcesPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Guides", path: "/resources" }])} />
      <div className="container-site">
        <div className="grid lg:grid-cols-2 gap-10 items-center mb-12">
          <div>
            <div className="badge-green mb-4">Guides</div>
            <h1 className="text-4xl font-black text-white mb-4">Wire guides for buyers and operators</h1>
            <p className="text-gray-400">
              Start with baler size, measure the bale, then match gauge, finish, and bundle counts. Every guide ends with a path back to the catalog.
            </p>
          </div>
          <SiteImage {...AUTHENTIC_IMAGES.singleTie} className="rounded-xl max-w-[220px] mx-auto" />
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {GUIDES.map((g) => (
            <Link key={g.href} href={g.href} className="card-dark">
              <h2 className="text-white font-bold mb-2">{g.title}</h2>
              <p className="text-sm text-gray-400">{g.desc}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
