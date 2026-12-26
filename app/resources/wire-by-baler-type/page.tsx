import type { Metadata } from "next";
import Link from "next/link";
import GuideShell from "@/components/GuideShell";
import ImageSlot from "@/components/ImageSlot";
import { BALER_WIRE_MATRIX } from "@/lib/education";
import { MAX_PAK_BALE_SIZE_NOTE, MAX_PAK_VERTICALS } from "@/lib/oem-compatibility";
import { OemVerticalTable } from "@/components/OemCompatibilityTable";
import JsonLd from "@/components/JsonLd";
import { chooseWireHowToJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Which Baling Wire for Vertical, Auto-Tie, and Two-Ram Balers",
  description: "Match wire format and typical gauge to vertical, horizontal manual, horizontal auto-tie, and two-ram balers.",
  alternates: { canonical: "/resources/wire-by-baler-type" },
};

const FAQS = [
  { q: "What gauge baling wire do vertical balers use?", a: "Most vertical balers typically use 12–14 ga galvanized single-loop ties. Cardboard is often 13–14 ga, with 14 ga typical for standard OCC. Follow the OEM specification." },
  { q: "What wire does a horizontal auto-tie baler use?", a: "Single-ram horizontal auto-tie balers typically use 10–12 ga continuous box or stump/stem wire. Two-ram balers use stand, carrier, or stump wire: 11–12 ga hi-tensile galvanized or 10–11 ga black annealed." },
];

export default function WireByBalerTypePage() {
  return (
    <GuideShell
      title="Wire by baler type"
      description="Start with how the machine ties the bale, then confirm gauge and finish with the manual."
      path="/resources/wire-by-baler-type"
      faqs={FAQS}
    >
      <JsonLd data={chooseWireHowToJsonLd()} />
      <div className="grid md:grid-cols-2 gap-4 items-start">
        <ImageSlot slot="baler-60x30" />
        <ImageSlot slot="horizontal-autotie-stump" />
      </div>
      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <caption className="sr-only">Typical wire format and gauge by baler type</caption>
          <thead>
            <tr className="bg-[#111] text-left text-gray-400">
              <th scope="col" className="px-4 py-3">Baler</th>
              <th scope="col" className="px-4 py-3">Wire format</th>
              <th scope="col" className="px-4 py-3">Typical gauge</th>
            </tr>
          </thead>
          <tbody>
            {BALER_WIRE_MATRIX.map((row) => (
              <tr key={row.baler} className="border-t border-white/5">
                <th scope="row" className="px-4 py-3 text-white">{row.baler}</th>
                <td className="px-4 py-3">{row.format}</td>
                <td className="px-4 py-3">{row.gauge}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Follow your baler manufacturer&apos;s wire specification. Auto-tie machines with fewer wires per bale usually need thicker wire than machines with 5 or 6 wires.</p>
      <p>{MAX_PAK_BALE_SIZE_NOTE} Max-Pak verticals use single-direction ties only.</p>
      <OemVerticalTable title="Max-Pak vertical baler compatibility" rows={MAX_PAK_VERTICALS} />
      <div className="flex flex-wrap gap-3">
        <Link href="/wire/by-baler/48x30" className="btn-ghost-green text-sm">48×30 wire</Link>
        <Link href="/wire/by-baler/60x30" className="btn-ghost-green text-sm">60×30 wire</Link>
        <Link href="/wire/by-baler/72x30" className="btn-ghost-green text-sm">72×30 wire</Link>
        <Link href="/wire/stump" className="btn-ghost-green text-sm">Stump wire</Link>
        <Link href="/resources/oem-baler-compatibility" className="btn-ghost-green text-sm">OEM compatibility</Link>
      </div>
    </GuideShell>
  );
}
