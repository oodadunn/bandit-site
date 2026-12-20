import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";
import SiteImage from "@/components/SiteImage";
import TieLengthCalculator from "@/components/TieLengthCalculator";
import JsonLd from "@/components/JsonLd";
import { howToJsonLd } from "@/lib/jsonld";
import { AUTHENTIC_IMAGES } from "@/lib/images";

export const metadata: Metadata = {
  title: "How to Measure Baling Wire and Bale Ties",
  description: "Calculate single-loop tie length from bale height and depth: 2 × height + 2 × depth + 12–18 inches.",
  alternates: { canonical: "/resources/how-to-measure-baling-wire" },
};

const FAQS = [
  { q: "How do I measure a single-loop bale tie?", a: "On most vertical-tie balers, tie length = 2 × bale height + 2 × bale depth + 12–18 inches. A standard 48 in high × 30 in deep bale typically needs 14 ft ties." },
  { q: "Does a 72-inch-wide bale need a longer tie than a 60-inch bale?", a: "Not when the ties wrap vertically. Width changes bale size, but tie length follows the two dimensions the wire wraps: height and depth." },
  { q: "Why does a Max-Pak MP7242 need 15–16 ft ties?", a: "MP7242 makes a 42 × 48 × 72 in bale. The 42 in chamber raises vertical wrap circumference to about 180 in (15 ft) before twist allowance, so 14 ft wire is too short." },
];

export default function MeasureGuidePage() {
  return (
    <GuideShell
      title="How to measure bale ties"
      description="Use the published vertical-tie formula, then confirm with the baler manual or current bundle label."
      path="/resources/how-to-measure-baling-wire"
      faqs={FAQS}
    >
      <JsonLd data={howToJsonLd({
        name: "How to measure a single-loop bale tie",
        description: "Calculate tie length from bale height and depth.",
        steps: [
          "Measure finished bale height and depth in inches.",
          "Multiply each dimension by 2 and add the results.",
          "Add 12–18 inches of tying allowance.",
          "Convert to feet and round up to the next catalog length.",
        ],
      })} />
      <SiteImage {...AUTHENTIC_IMAGES.singleTie} className="rounded-xl max-w-[220px] mx-auto" />
      <p id="tie-length-formula">Vertical-tie balers: tie length = 2 × bale height + 2 × bale depth + 12–18 in.</p>
      <p>Worked example: a 60 in wide × 48 in high × 30 in deep bale uses 48×2 + 30×2 = 156 in, plus 12 in = 168 in = 14 ft. The same 48 × 30 wrap on a 72 in wide bale is still 14 ft.</p>
      <p>Horizontal-tie balers: tie length = 2 × bale length + 2 × bale width + 12–18 in. Larger verticals with a 40 in deep chamber often use 16 ft ties. Max-Pak MP7242 uses a 42 in chamber: 48×2 + 42×2 = 180 in (15 ft) before allowance, so 15–16 ft ties are typical. Horizontal balers commonly use 18 ft or 21 ft ties.</p>
      <TieLengthCalculator />
    </GuideShell>
  );
}
