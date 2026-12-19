import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";
import JsonLd from "@/components/JsonLd";
import { howToJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "How to Tie Single-Loop Bale Ties",
  description: "Operator steps for feeding, looping, and wrapping single-loop bale ties.",
  alternates: { canonical: "/resources/how-to-tie-single-loop-bale-ties" },
};

const STEPS = [
  "Put on eye protection and gloves.",
  "Feed the tie through the slot in the platen or bale.",
  "Bring the plain end around the bale to meet the loop at the front.",
  "Pass the plain end through the loop and pull tight, leaving slight slack for bale expansion.",
  "Bend the plain end back over the loop and wrap it.",
  "Repeat for each wire slot and tighten if needed.",
];

export default function TieHowToPage() {
  return (
    <GuideShell
      title="How to tie single-loop bale ties"
      description="A short operator sequence for hand-tying single-loop bale ties."
      path="/resources/how-to-tie-single-loop-bale-ties"
      faqs={[{ q: "How do I tie a single-loop bale tie?", a: "Feed the tie through the slot, bring the plain end around to the loop, pass it through, pull tight, then wrap the plain end back over the loop." }]}
    >
      <JsonLd data={howToJsonLd({ name: "How to tie single-loop bale ties", description: "Hand-tying steps for single-loop bale ties.", steps: STEPS })} />
      <ol className="list-decimal pl-5 space-y-2">
        {STEPS.map((step) => <li key={step}>{step}</li>)}
      </ol>
    </GuideShell>
  );
}
