import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";

export const metadata: Metadata = {
  title: "Galvanized vs Black Annealed vs Hi-Tensile Baling Wire",
  description: "Compare galvanized, black annealed, painted, and hi-tensile baling wire finishes for storage and baler type.",
  alternates: { canonical: "/resources/galvanized-vs-black-annealed-vs-hi-tensile" },
};

const FAQS = [
  { q: "Galvanized vs black annealed vs hi-tensile: which should I use?", a: "Use galvanized wire when rust resistance matters. Black annealed is softer and common on single-ram auto-tie. Hi-tensile galvanized is more rigid and used mainly on two-ram and automatic tying machines." },
];

export default function FinishGuidePage() {
  return (
    <GuideShell
      title="Galvanized vs black annealed vs hi-tensile"
      description="Finish affects rust resistance, flexibility, and which balers the wire is typically used on."
      path="/resources/galvanized-vs-black-annealed-vs-hi-tensile"
      faqs={FAQS}
    >
      <p><strong className="text-white">Galvanized:</strong> zinc coating resists rust and corrosion. Common when bales or wire are stored outdoors, in damp conditions, or for long periods.</p>
      <p><strong className="text-white">Black annealed:</strong> annealed for ductility, with a light oil coat that helps feeding. Standard for many single-ram auto-tie balers. It can rust if stored or used outdoors.</p>
      <p><strong className="text-white">Painted / silver-painted:</strong> some suppliers sell painted hand-tie wire, including silver-painted black annealed ties. Treat those labels as a market variant and match the finish your baler already uses.</p>
      <p><strong className="text-white">Hi-tensile galvanized:</strong> more rigid than annealed wire. Used mainly in two-ram balers and automatic wire-tying machines.</p>
    </GuideShell>
  );
}
