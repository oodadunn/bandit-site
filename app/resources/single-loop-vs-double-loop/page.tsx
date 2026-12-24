import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";
import SiteImage from "@/components/SiteImage";
import { AUTHENTIC_IMAGES } from "@/lib/images";

export const metadata: Metadata = {
  title: "Single-Loop vs Double-Loop Bale Ties",
  description: "Single-loop ties have one loop and a plain end. Double-loop ties have loops on both ends.",
  alternates: { canonical: "/resources/single-loop-vs-double-loop" },
};

const FAQS = [
  { q: "Single-loop vs double-loop bale ties?", a: "A single-loop tie has one formed loop and a plain end that feeds through the loop and bends back. A double-loop tie has loops on both ends that hook together." },
];

export default function LoopComparePage() {
  return (
    <GuideShell
      title="Single-loop vs double-loop bale ties"
      description="Match the loop style your baler and operators already use."
      path="/resources/single-loop-vs-double-loop"
      faqs={FAQS}
    >
      <SiteImage {...AUTHENTIC_IMAGES.singleTie} className="rounded-xl max-w-[220px] mx-auto" />
      <p>Single-loop ties are pre-cut pieces with one formed loop and a straight end. Operators feed the plain end through the loop and wrap it back. Bandit Wire&apos;s catalog is galvanized single-loop ties.</p>
      <p>Double-loop ties have a loop on each end that hooks together. They are used on some larger verticals and on highly compressible or expanding materials such as tires, foam, and fibers. Bandit Wire does not stock double-loop ties; match galvanized single-loop to the current bundle or ask for a quote if a machine requires double-loop.</p>
    </GuideShell>
  );
}
