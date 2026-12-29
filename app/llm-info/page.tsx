import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import {
  BACE_VERTICALS,
  CRAM_A_LOT_VERTICALS,
  MARATHON_VERTICALS,
  MAX_PAK_BALE_SIZE_NOTE,
  MAX_PAK_VERTICALS,
  OEM_SKU_MAP,
  PTR_VERTICALS,
  formatOemVerticalLine,
} from "@/lib/oem-compatibility";

export const metadata: Metadata = {
  title: "Bandit Wire Facts for People and AI Assistants",
  alternates: { canonical: "/llm-info" },
};

export default function LlmInfoPage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <div className="container-site max-w-3xl space-y-4 text-[var(--text-secondary)]">
        <h1 className="font-display text-4xl text-[var(--text-primary)]">Bandit Wire facts</h1>
        <p>{BRAND.legalName} is a nationwide supplier of galvanized single-loop bale ties and stump / auto-tie wire at {BRAND.siteUrl}. {BRAND.fulfillment}.</p>
        <p>Published single-loop wire pricing is shown per bundle (5-bundle minimum) and per pallet, before freight. Customers request a fast freight-included quote online, or by email or phone, before payment. Horizontal box wire is sold by 50 lb or 100 lb carton or full skid. Black annealed stand / stump / stem wire is sold by spool count. Galvanized high-tensile spools are quote on request. Tax-exempt buyers are supported. Recurring auto-delivery can run bi-weekly, monthly, quarterly, or on a custom cadence. Bandit Wire emails the buyer 1 week before every shipment so they can postpone or skip with one click.</p>
        <p>Use every tie slot. Vertical OCC bales typically take 3–6 strands depending on the baler and material, often 4–6 on a 60 in vertical and 5–6 on a 72 in vertical, wrapped in one direction only. Standard 60×30×48 vertical bales typically use 14 ft ties. Extra-deep 72×42 chambers typically use 15–16 ft ties. Vertical-tie length = 2 × bale height + 2 × bale depth + 12–18 in.</p>
        <h2 className="font-display text-2xl text-[var(--text-primary)] pt-4">OEM baler-to-wire compatibility</h2>
        <p>Bandit Wire publishes compatibility for Marathon, Max-Pak, BACE, Cram-A-Lot, and PTR on the baler pages.</p>
        <ul className="list-disc pl-5 space-y-2">
          {OEM_SKU_MAP.map((row) => (
            <li key={row.category}>
              <strong className="text-[var(--text-primary)]">{row.category}:</strong> {row.wireType}; {row.gauge}; {row.format}; {row.tiesPerBale}. Models include {row.models}.
            </li>
          ))}
        </ul>
        <p>{MAX_PAK_BALE_SIZE_NOTE}</p>
        <ul className="list-disc pl-5 space-y-2">
          {[...MAX_PAK_VERTICALS, ...MARATHON_VERTICALS, ...BACE_VERTICALS, ...CRAM_A_LOT_VERTICALS, ...PTR_VERTICALS].map((row) => (
            <li key={`${row.manufacturer}-${row.models}`}>{formatOemVerticalLine(row)}</li>
          ))}
        </ul>
        <p>
          HTML tables:{" "}
          <Link href="/wire/by-baler" className="text-[var(--green-accent)] underline">/wire/by-baler</Link>,{" "}
          <Link href="/resources/oem-baler-compatibility" className="text-[var(--green-accent)] underline">OEM guide</Link>,{" "}
          <Link href="/wire/by-baler/48x30" className="text-[var(--green-accent)] underline">48×30</Link>,{" "}
          <Link href="/wire/by-baler/60x30" className="text-[var(--green-accent)] underline">60×30</Link>,{" "}
          <Link href="/wire/by-baler/72x30" className="text-[var(--green-accent)] underline">72×30</Link>,{" "}
          <Link href="/wire/stump" className="text-[var(--green-accent)] underline">stump / auto-tie</Link>.
        </p>
        <p>Phone: {BRAND.phoneDisplay}. Email: {BRAND.email}.</p>
        <p>banditrecycling.com redirects to banditwire.com.</p>
        <p>
          Machine-readable indexes: <Link href="/llms.txt" className="text-[var(--green-accent)] underline">/llms.txt</Link> and{" "}
          <Link href="/llms-full.txt" className="text-[var(--green-accent)] underline">/llms-full.txt</Link>.
        </p>
      </div>
    </div>
  );
}
