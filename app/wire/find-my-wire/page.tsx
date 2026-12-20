import type { Metadata } from "next";
import Link from "next/link";
import FindMyWireSelector from "@/components/FindMyWireSelector";
import JsonLd from "@/components/JsonLd";
import { breadcrumbJsonLd, howToJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Find Your Bale Wire",
  description:
    "Guided 3-step selector: choose vertical 48×30, 60×30, 72×30, or horizontal auto-tie, pick an OEM brand or bale size, and get the recommended gauge, length, and tie count.",
  alternates: { canonical: "/wire/find-my-wire" },
};

export default function FindMyWirePage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Find My Wire", path: "/wire/find-my-wire" }])} />
      <JsonLd
        data={howToJsonLd({
          name: "Find the right baling wire for your baler",
          description: "Match Bandit Wire to a vertical or horizontal baler in three steps.",
          steps: [
            "Choose Vertical 48×30, Vertical 60×30, Vertical 72×30, or Horizontal auto-tie / closed-end.",
            "Pick an OEM brand and model from Marathon, Max-Pak, BACE, Cram-A-Lot, or PTR, or continue with bale size.",
            "Review the recommended gauge, tie length, and ties per bale, then order bundles or a pallet.",
          ],
        })}
      />
      <div className="container-site">
        <p className="badge-green mb-4">Find My Wire</p>
        <h1 className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] mb-4">
          Match the wire to the baler in three steps.
        </h1>
        <p className="text-[var(--text-secondary)] max-w-2xl mb-10">
          Start with the machine, confirm the OEM model or bale size, then order the recommended gauge and length. Max-Pak 48 in verticals typically use 13–14 ft single-loop ties, 4 per bale. Standard 60×30×48 bales typically use 14 ft ties, 4–5 per bale; 72×30×48 wide bales typically use 14 ft ties, 5–6 per bale. Max-Pak MP7242 extra-deep chambers use 15–16 ft ties. Vertical ties wrap in one direction only.
        </p>
        <FindMyWireSelector />
        <p className="text-sm text-[var(--text-secondary)] mt-10">
          Prefer to browse every SKU?{" "}
          <Link href="/wire/order" className="text-[var(--green-accent)] underline">
            Open the single-loop catalog
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
