import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";

export const metadata: Metadata = {
  title: "Baling Wire Glossary",
  description: "Definitions for bale ties, stump wire, gauge, gaylord, and related baling terms.",
  alternates: { canonical: "/resources/glossary" },
};

const TERMS = [
  ["Bale tie", "A pre-cut wire used to bind a bale, usually sold by the bundle."],
  ["Single-loop", "A bale tie with one formed loop and a plain end."],
  ["Double-loop", "A bale tie with loops on both ends that hook together."],
  ["Box wire", "Continuous wire packed in a box for automatic tying."],
  ["Stem / stump / carrier / stand wire", "Continuous wire on a carrier or stand, used on auto-tie and two-ram machines."],
  ["Gauge", "Wire thickness. A lower gauge number is thicker wire."],
  ["Half gauge", "A size between two whole gauges. Steel wire gauge diameters are 0.099 in for 12.5 ga, 0.086 in for 13.5 ga, and 0.076 in for 14.5 ga."],
  ["Tensile strength", "Steel strength measured in psi."],
  ["Break / load strength", "Force in pounds required to break the wire."],
  ["Elongation", "How far the wire stretches before breaking."],
  ["Galvanized", "Zinc-coated wire for rust resistance."],
  ["Black annealed", "Soft annealed wire, often with a light oil coat."],
  ["Hi-tensile", "Higher-strength, more rigid wire used on many two-ram machines."],
  ["OCC", "Old corrugated containers, the common cardboard recycling grade."],
  ["Gaylord", "A bulk container or counted pallet quantity of wire bundles."],
];

export default function GlossaryPage() {
  return (
    <GuideShell title="Glossary" description="Short definitions used across the Bandit Wire catalog and guides." path="/resources/glossary" faqs={[]}>
      <dl className="space-y-4">
        {TERMS.map(([term, def]) => (
          <div key={term} className="card-dark">
            <dt className="text-white font-semibold">{term}</dt>
            <dd className="text-sm text-gray-400 mt-1">{def}</dd>
          </div>
        ))}
      </dl>
    </GuideShell>
  );
}
