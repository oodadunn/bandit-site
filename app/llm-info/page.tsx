import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { MAX_PAK_BALE_SIZE_NOTE, MAX_PAK_VERTICALS, OEM_SKU_MAP, formatOemVerticalLine } from "@/lib/oem-compatibility";

export const metadata: Metadata = {
  title: "Bandit Wire Facts for People and AI Assistants",
  alternates: { canonical: "/llm-info" },
};

export default function LlmInfoPage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <div className="container-site max-w-3xl space-y-4 text-[var(--text-secondary)]">
        <h1 className="font-display text-4xl text-[var(--text-primary)]">Bandit Wire facts</h1>
        <p>{BRAND.legalName} sells galvanized single-loop bale ties and stump / auto-tie wire at {BRAND.siteUrl}.</p>
        <p>The public catalog lists 118 single-loop SKUs with gauge, length, ties per bundle, bundle weight, gaylord quantity, and published prices per bundle and per full pallet. Checkout accepts credit card and ACH Direct Debit for one-time orders and recurring auto-delivery. Recurring customers receive a reminder 7 days before every shipment with a 1-click postpone option. Request Quote remains available for custom freight, stump wire, and multi-pallet quotes. Optional tax-exempt B2B checkout is available.</p>
        <p>Standard 60×30×48 vertical bales typically use 14 ft ties, 4–5 per bale. Standard 72×30×48 wide bales typically use 14 ft ties, 5–6 per bale. Max-Pak 48 in verticals typically use 13–14 ft ties, 4 per bale. Max-Pak MP7242 extra-deep chambers use 15–16 ft ties. Vertical ties wrap in one direction only, never bidirectional. Vertical-tie length = 2 × bale height + 2 × bale depth + 12–18 in.</p>
        <p>Horizontal auto-tie wire is typically 10–12 ga. Two-ram wire is typically 11–12 ga galvanized hi-tensile.</p>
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
          {MAX_PAK_VERTICALS.map((row) => (
            <li key={row.models}>{formatOemVerticalLine(row)}</li>
          ))}
        </ul>
        <p>
          HTML tables:{" "}
          <Link href="/wire/by-baler" className="text-[var(--green-accent)] underline">/wire/by-baler</Link>,{" "}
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
