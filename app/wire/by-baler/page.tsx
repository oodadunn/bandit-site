import type { Metadata } from "next";
import Link from "next/link";
import { BALER_SIZES } from "@/lib/baler-match";

export const metadata: Metadata = {
  title: "Wire by Baler Size — 60×30 and 72×30 Vertical Balers",
  description: "Match single-loop bale ties to 60×30 and 72×30 vertical balers in two clicks.",
  alternates: { canonical: "/wire/by-baler" },
};

export default function WireByBalerPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site">
        <div className="badge-green mb-4">Wire by Baler Size</div>
        <h1 className="text-4xl font-black text-white mb-4">Know the baler size? Start here.</h1>
        <p className="text-gray-400 max-w-2xl mb-10">
          60×30 and 72×30 vertical balers are the fastest path to the right single-loop ties. Confirm the final gauge and length against your current wire label.
        </p>
        <div className="grid md:grid-cols-2 gap-6">
          {BALER_SIZES.map((baler) => (
            <Link key={baler.id} href={`/wire/by-baler/${baler.id}`} className="card-dark border-[#39FF14]/30 hover:border-[#39FF14]">
              <div className="text-4xl font-black text-[#39FF14] mb-3">{baler.label}</div>
              <h2 className="text-xl font-bold text-white mb-2">{baler.title}</h2>
              <p className="text-sm text-gray-400 mb-4">{baler.summary}</p>
              <span className="text-sm text-[#39FF14]">See matching ties →</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
