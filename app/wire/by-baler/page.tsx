import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import { OemTablesForBaler } from "@/components/OemCompatibilityTable";
import JsonLd from "@/components/JsonLd";
import { BALER_SIZES } from "@/lib/baler-match";
import { BANDIT_PHOTOS } from "@/lib/images";
import { MAX_PAK_VERTICALS } from "@/lib/oem-compatibility";
import { breadcrumbJsonLd, oemCompatibilityJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Wire by Baler Size — 48×30, 60×30, 72×30, and OEM Compatibility",
  description:
    "Match single-loop bale ties to 48×30, 60×30, and 72×30 vertical balers, with OEM compatibility tables for Marathon, Max-Pak, BACE, Cram-A-Lot, and PTR.",
  alternates: { canonical: "/wire/by-baler" },
};

const PHOTOS = {
  "48x30": BANDIT_PHOTOS.baler60x30,
  "60x30": BANDIT_PHOTOS.baler60x30,
  "72x30": BANDIT_PHOTOS.baler72x30,
} as const;

export default function WireByBalerPage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Wire by baler size", path: "/wire/by-baler" }])} />
      <JsonLd
        data={oemCompatibilityJsonLd({
          name: "Max-Pak vertical baler OEM compatibility",
          path: "/wire/by-baler",
          rows: MAX_PAK_VERTICALS,
        })}
      />
      <div className="container-site space-y-12">
        <div>
          <p className="badge-green mb-4">Wire by Baler Size</p>
          <h1 className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] mb-4">Know the baler size? Start here.</h1>
          <p className="text-[var(--text-secondary)] max-w-2xl">
            Max-Pak 48 in verticals typically use 13–14 ft single-loop ties. 60×30 and 72×30 vertical balers typically use 14 ft ties because length follows bale height and depth. Standard 60×30 bales usually take 4–5 ties; 72×30 wide bales usually take 5–6. Max-Pak MP7242 extra-deep chambers use 15–16 ft ties. Ties wrap in one direction only, never bidirectional. Confirm gauge against the OEM table and your current bundle label.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {BALER_SIZES.map((baler) => (
            <Link key={baler.id} href={`/wire/by-baler/${baler.id}`} className="min-w-0 overflow-hidden">
              <CoverImage
                src={PHOTOS[baler.id].src}
                alt={PHOTOS[baler.id].alt}
                sizes="(min-width: 768px) 45vw, 90vw"
                className="rounded-xl"
              />
              <div className="pt-4">
                <div className="font-display text-3xl text-[var(--green-accent)]">{baler.label}</div>
                <h2 className="text-xl font-semibold text-[var(--text-primary)] mt-1">{baler.title}</h2>
                <p className="text-sm text-[var(--text-secondary)] mt-2">{baler.summary}</p>
              </div>
            </Link>
          ))}
        </div>
        <OemTablesForBaler size="all" />
        <p className="text-sm text-[var(--text-secondary)]">
          Horizontal auto-tie machines use stump or box wire. See the{" "}
          <Link href="/wire/stump" className="text-[var(--green-accent)] underline">stump wire page</Link>
          {" "}or{" "}
          <Link href="/wire/find-my-wire" className="text-[var(--green-accent)] underline">Find My Wire</Link>.
        </p>
      </div>
    </div>
  );
}
