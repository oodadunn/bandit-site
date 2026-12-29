import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import Reveal from "@/components/Reveal";
import { OemTablesForBaler } from "@/components/OemCompatibilityTable";
import JsonLd from "@/components/JsonLd";
import { BALER_SIZES } from "@/lib/baler-match";
import { BANDIT_PHOTOS } from "@/lib/images";
import { ALL_OEM_VERTICALS } from "@/lib/oem-compatibility";
import { breadcrumbJsonLd, oemCompatibilityJsonLd } from "@/lib/jsonld";
import { VerticalBalerIcon } from "@/components/bandit-icons";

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
          name: "Vertical baler OEM compatibility",
          path: "/wire/by-baler",
          rows: ALL_OEM_VERTICALS,
        })}
      />
      <div className="container-site space-y-12">
        <div>
          <p className="badge-green mb-4">Wire by Baler Size</p>
          <h1 className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] mb-4 flex items-center gap-3">
            <VerticalBalerIcon size={32} className="text-[var(--text-secondary)]" />
            Know the baler size? Start here.
          </h1>
          <p className="text-[var(--text-secondary)] max-w-2xl">
            Max-Pak 48 in verticals typically use 13–14 ft single-loop ties. 60×30 and 72×30 vertical balers typically use 14 ft ties because length follows bale height and depth. Use every tie slot; typical 60 in OCC verticals run 4–6 ties and typical 72 in verticals run 5–6, wrapped in one direction only. Extra-deep 72×42 chambers typically use 15–16 ft ties. Confirm gauge against the OEM table and your current bundle label.
          </p>
        </div>
        <div className="grid md:grid-cols-3 gap-6">
          {BALER_SIZES.map((baler, index) => (
            <Reveal key={baler.id} delay={index * 80}>
              <Link href={`/wire/by-baler/${baler.id}`} className="media-card group min-w-0 overflow-hidden">
                <CoverImage
                  src={PHOTOS[baler.id].src}
                  alt={PHOTOS[baler.id].alt}
                  sizes="(min-width: 768px) 45vw, 90vw"
                  className="media-frame rounded-xl"
                  zoom
                />
                <div className="pt-4">
                  <div className="font-display text-3xl text-[var(--green-accent)]">{baler.label}</div>
                  <h2 className="text-xl font-semibold text-[var(--text-primary)] mt-1">
                    {baler.title}
                    <span className="card-arrow" aria-hidden>
                      →
                    </span>
                  </h2>
                  <p className="text-sm text-[var(--text-secondary)] mt-2">{baler.summary}</p>
                </div>
              </Link>
            </Reveal>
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
