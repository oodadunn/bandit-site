import type { Metadata } from "next";
import Link from "next/link";
import WireCatalog from "@/components/WireCatalog";
import SiteImage from "@/components/SiteImage";
import { AUTHENTIC_IMAGES } from "@/lib/images";

export const metadata: Metadata = {
  title: "Find Your Bale Wire",
  description: "Identify galvanized single-loop bale ties by SKU, gauge, length, or baler size.",
  alternates: { canonical: "/wire/find-my-wire" },
};

export default function FindMyWirePage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site">
        <div className="grid lg:grid-cols-2 gap-8 items-center mb-10">
          <div>
            <div className="badge-green mb-4">Find My Wire</div>
            <h1 className="text-4xl font-black text-white mb-4">Match the wire already on your floor.</h1>
            <p className="text-gray-400 max-w-2xl">
              Read the bundle label as length × gauge × count. Search that SKU, or start from baler size if the label is gone.
            </p>
          </div>
          <SiteImage {...AUTHENTIC_IMAGES.singleTie} className="max-w-[220px] mx-auto" />
        </div>
        <div className="flex flex-wrap gap-3 mb-10">
          <Link href="/wire/by-baler/60x30" className="btn-primary">60×30 baler</Link>
          <Link href="/wire/by-baler/72x30" className="btn-primary">72×30 baler</Link>
          <Link href="/wire/stump" className="btn-secondary">Auto-tie stump wire</Link>
        </div>
        <WireCatalog />
      </div>
    </div>
  );
}
