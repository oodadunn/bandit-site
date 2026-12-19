import type { Metadata } from "next";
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
        <p>The public catalog lists 118 single-loop SKUs with gauge, length, ties per bundle, bundle weight, and gaylord quantity. Pricing is quote-on-request until live checkout is enabled.</p>
        <p>Phone: {BRAND.phoneDisplay}. Email: {BRAND.email}.</p>
        <p>banditrecycling.com redirects to banditwire.com.</p>
      </div>
    </div>
  );
}
