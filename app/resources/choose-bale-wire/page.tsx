import type { Metadata } from "next";
import Link from "next/link";
import GuideShell from "@/components/GuideShell";
import JsonLd from "@/components/JsonLd";
import { CHOOSE_WIRE_HOWTO_STEPS, chooseWireHowToJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "How to Choose Bale Wire Gauge and Length",
  description:
    "Choose baling wire gauge and length for a vertical baler, then use every tie slot in one direction only.",
  alternates: { canonical: "/resources/choose-bale-wire" },
};

const FAQS = [
  {
    q: "How many wires does a standard vertical OCC bale use?",
    a: "Use every tie slot. Vertical OCC bales typically take 3–6 strands depending on the baler and material, often 4–6 on a 60 in vertical and 5–6 on a 72 in vertical, always wrapped in one direction only.",
  },
  {
    q: "What gauge should I use for cardboard?",
    a: "14 ga is typical for standard OCC. Step to 13 ga for heavy OCC, and to 13 ga or 12 ga for plastics, foam, or high-density loads. Confirm with the baler manual or current bundle label.",
  },
];

export default function ChooseBaleWirePage() {
  return (
    <GuideShell
      title="How to choose bale wire"
      description="Match format, gauge, and length to the baler, then use every tie slot in one direction only."
      path="/resources/choose-bale-wire"
      faqs={FAQS}
    >
      <JsonLd data={chooseWireHowToJsonLd()} />
      <ol className="list-decimal pl-5 space-y-2">
        {CHOOSE_WIRE_HOWTO_STEPS.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p>
        Standard 60×30 verticals typically use 14 ft ties. Extra-deep 72×42 chambers typically need 15–16 ft ties.
        Single-loop wire is sold by the bundle with a 5-bundle minimum, or by the full pallet.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/wire/by-baler" className="btn-primary">Wire by baler size</Link>
        <Link href="/wire/find-my-wire" className="btn-secondary">Find My Wire</Link>
        <Link href="/wire/order" className="btn-ghost-green">Shop single-loop ties</Link>
        <Link href="/resources/bale-ties-vs-box-wire-vs-stump-wire" className="btn-secondary">Ties vs box vs stump</Link>
        <Link href="/tools/baling-wire-cost-per-bale" className="btn-secondary">Cost per bale</Link>
      </div>
    </GuideShell>
  );
}
