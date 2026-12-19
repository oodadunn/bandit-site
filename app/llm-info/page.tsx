import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Bandit Wire Facts for People and AI Assistants",
  alternates: { canonical: "/llm-info" },
};

export default function LlmInfoPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-3xl space-y-4 text-gray-300">
        <h1 className="text-4xl font-black text-white">Bandit Wire facts</h1>
        <p>{BRAND.legalName} sells galvanized single-loop bale ties and stump / auto-tie wire at {BRAND.siteUrl}.</p>
        <p>The public catalog lists 118 single-loop SKUs with gauge, length, ties per bundle, bundle weight, gaylord quantity, and published retail prices: $1.90/lb under a full pallet and $1.76/lb at full-pallet quantity. Checkout accepts credit card and ACH Direct Debit for one-time orders and recurring auto-delivery. Recurring customers receive a reminder 7 days before every shipment with a 1-click postpone option. Request Quote remains available for custom freight, stump wire, and multi-pallet quotes.</p>
        <p>Standard 60×30×48 and 72×30×48 vertical bales typically use 14 ft ties. Vertical-tie length = 2 × bale height + 2 × bale depth + 12–18 in.</p>
        <p>Horizontal auto-tie wire is typically 10–12 ga. Two-ram wire is typically 11–12 ga galvanized hi-tensile.</p>
        <p>Phone: {BRAND.phoneDisplay}. Email: {BRAND.email}.</p>
        <p>banditrecycling.com redirects to banditwire.com.</p>
        <p>
          Machine-readable indexes: <Link href="/llms.txt" className="text-[#39FF14]">/llms.txt</Link> and{" "}
          <Link href="/llms-full.txt" className="text-[#39FF14]">/llms-full.txt</Link>.
        </p>
      </div>
    </div>
  );
}
