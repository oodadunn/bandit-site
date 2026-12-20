import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How to Choose Bale Wire for Your Baler",
  alternates: { canonical: "/resources/choose-bale-wire" },
};

export default function ChooseBaleWirePage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-3xl">
        <h1 className="text-4xl font-black text-white mb-4">How to choose bale wire</h1>
        <div className="space-y-4 text-gray-400 leading-relaxed">
          <p>Start with format. Vertical manual-tie balers use pre-cut single-loop ties. Horizontal auto-tie balers use continuous stump / auto-tie wire.</p>
          <p>Then match gauge and length to the baler manual or the label on your current bundle. A lower gauge number is thicker wire.</p>
          <p>If you only know the machine size, start with a 48×30, 60×30, or 72×30 vertical baler match. Max-Pak 48 in verticals typically use 13–14 ft ties; Max-Pak MP7242 extra-deep chambers use 15–16 ft ties. Vertical ties wrap in one direction only.</p>
        </div>
        <div className="mt-8 flex gap-3">
          <Link href="/wire/by-baler" className="btn-primary">Wire by baler size</Link>
          <Link href="/wire/order" className="btn-secondary">Shop single-loop ties</Link>
        </div>
      </div>
    </div>
  );
}
