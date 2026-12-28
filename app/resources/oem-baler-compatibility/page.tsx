import type { Metadata } from "next";
import Link from "next/link";
import GuideShell from "@/components/GuideShell";
import JsonLd from "@/components/JsonLd";
import { OemHorizontalTable, OemVerticalTable } from "@/components/OemCompatibilityTable";
import {
  BACE_V72HD_NOTE,
  BACE_VERTICALS,
  CRAM_A_LOT_VERTICALS,
  MARATHON_VERTICALS,
  MAX_PAK_VERTICALS,
  OEM_HORIZONTAL,
  PTR_VERTICALS,
} from "@/lib/oem-compatibility";
import { oemCompatibilityJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "OEM Baler Compatibility — Max-Pak, Marathon, BACE, Cram-A-Lot, PTR",
  description:
    "Match single-loop bale ties to Max-Pak, Marathon, BACE, Cram-A-Lot, and PTR balers, including 60×30, 72×30, and extra-deep 72×42 chambers.",
  alternates: { canonical: "/resources/oem-baler-compatibility" },
};

const FAQS = [
  {
    q: "Which OEM balers does Bandit Wire publish compatibility for?",
    a: "Bandit Wire publishes Max-Pak and Marathon tables plus BACE, Cram-A-Lot, and PTR compatibility guidance. Standard 60×30 verticals typically use 14 ft ties. Extra-deep 72×42 chambers typically use 15–16 ft ties.",
  },
  {
    q: "Is BACE V72HD a real model?",
    a: BACE_V72HD_NOTE,
  },
];

export default function OemCompatibilityGuidePage() {
  return (
    <GuideShell
      title="OEM baler compatibility"
      description="Start with the published bale size, then match length and gauge. Use every tie slot; typical vertical OCC wraps run 3–6 strands depending on the baler, in one direction only."
      path="/resources/oem-baler-compatibility"
      faqs={FAQS}
      wide
    >
      <JsonLd
        data={oemCompatibilityJsonLd({
          name: "Bandit Wire OEM baler compatibility",
          path: "/resources/oem-baler-compatibility",
          rows: [...MAX_PAK_VERTICALS, ...MARATHON_VERTICALS, ...BACE_VERTICALS, ...CRAM_A_LOT_VERTICALS, ...PTR_VERTICALS],
        })}
      />
      <p>
        Max-Pak rows use the official brochure. Marathon rows use published V-6030 HD and V-7230 HD specifications.
        BACE, Cram-A-Lot, and PTR wire recommendations are marked as general sizing guidance when they are not taken from an uploaded OEM brochure.
        Confirm gauge and length with the baler manual or the current bundle label.
      </p>
      <OemVerticalTable title="Max-Pak vertical balers" rows={MAX_PAK_VERTICALS} />
      <OemVerticalTable title="Marathon vertical balers" rows={MARATHON_VERTICALS} />
      <OemVerticalTable title="BACE vertical balers" rows={BACE_VERTICALS} note={BACE_V72HD_NOTE} />
      <OemVerticalTable title="Cram-A-Lot vertical balers" rows={CRAM_A_LOT_VERTICALS} />
      <OemVerticalTable title="PTR vertical balers" rows={PTR_VERTICALS} />
      <OemHorizontalTable rows={OEM_HORIZONTAL} />
      <div className="flex flex-wrap gap-3">
        <Link href="/balers/max-pak" className="btn-secondary">Max-Pak</Link>
        <Link href="/balers/marathon" className="btn-secondary">Marathon</Link>
        <Link href="/balers/ptr" className="btn-secondary">PTR</Link>
        <Link href="/balers/cram-a-lot" className="btn-secondary">Cram-A-Lot</Link>
        <Link href="/balers/bace" className="btn-secondary">BACE</Link>
        <Link href="/wire/find-my-wire" className="btn-primary">Find My Wire</Link>
        <Link href="/wire/by-baler" className="btn-secondary">Wire by baler size</Link>
      </div>
    </GuideShell>
  );
}
