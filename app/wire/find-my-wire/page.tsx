import type { Metadata } from "next";
import Link from "next/link";
import FindMyWireSelector from "@/components/FindMyWireSelector";
import JsonLd from "@/components/JsonLd";
import Reveal from "@/components/Reveal";
import { breadcrumbJsonLd, chooseWireHowToJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Find Your Bale Wire",
  description:
    "Guided 3-step selector: choose vertical 60×30 or 72×30 / 72×40, or horizontal auto-tie, pick an OEM brand or bale size, and get the recommended gauge, length, and tie count.",
  alternates: { canonical: "/wire/find-my-wire" },
};

export default function FindMyWirePage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Find My Wire", path: "/wire/find-my-wire" }])} />
      <JsonLd data={chooseWireHowToJsonLd()} />
      <div className="container-site">
        <p className="badge-green mb-4">Find My Wire</p>
        <h1 className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] mb-4">
          Match the wire to the baler in three steps.
        </h1>
        <p className="text-[var(--text-secondary)] max-w-2xl mb-10">
          Start with the machine, confirm the OEM model or bale size, then order the recommended gauge and length. Standard US mill-size 60×30×40–48 in vertical bales typically use 14 ft ties and 4–6 strands depending on the machine. Heavy-duty 72×30 or 72×40 vertical bales typically use 14–16 ft ties and 5–6 strands per bale. Max-Pak MP7242 extra-deep chambers use 15–16 ft ties. Closed-door horizontal manuals still need a wire-length pick. Vertical ties wrap in one direction only.
        </p>
        <Reveal>
          <FindMyWireSelector />
        </Reveal>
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
