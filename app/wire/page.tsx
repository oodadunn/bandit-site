import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { BALER_SIZES } from "@/lib/baler-match";
import { WIRE_CATALOG } from "@/lib/wire-catalog";
import { BRAND } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Shop Baling Wire — Single-Loop Ties, Stump Wire & Baler Match",
  description:
    "Browse 118 galvanized single-loop bale tie SKUs, stump / auto-tie spools, and wire matched to 60×30 and 72×30 vertical balers.",
  alternates: { canonical: "/wire" },
};

export default function WirePage() {
  return (
    <>
      <section className="bg-[#0A0A0A] py-16">
        <div className="container-site">
          <div className="badge-green mb-4">Shop Wire</div>
          <h1 className="text-4xl sm:text-5xl font-black text-white mb-4">Baling wire, without the scavenger hunt.</h1>
          <p className="text-gray-400 max-w-2xl mb-8">
            {WIRE_CATALOG.length} galvanized single-loop SKUs, stump wire for auto-tie balers, and a two-click path if you only know your baler size.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/wire/order" className="btn-primary">Browse single-loop ties</Link>
            <Link href="/reorder" className="btn-ghost-green">Quick Reorder</Link>
          </div>
        </div>
      </section>

      <section className="py-16 bg-[#050505]">
        <div className="container-site grid md:grid-cols-3 gap-4">
          {[
            { href: "/wire/order", title: "Single-Loop Bale Ties", desc: "Filter by gauge 11/12/13/14, length, and ties per bundle. Bundle weights and gaylord quantities stay visible." },
            { href: "/wire/stump", title: "Stump / Auto-Tie Wire", desc: "11 & 12 GA high tensile and 10 & 11 GA black annealed spools, about 1,800 lb, with fast quote requests." },
            { href: "/wire/by-baler", title: "Wire by Baler Size", desc: "60×30 and 72×30 vertical balers up front so buyers land on matching ties quickly." },
          ].map((card) => (
            <Link key={card.href} href={card.href} className="card-dark hover:border-[#39FF14]/40">
              <h2 className="text-xl font-bold text-white mb-2">{card.title}</h2>
              <p className="text-sm text-gray-400 mb-4">{card.desc}</p>
              <span className="text-xs text-[#39FF14] flex items-center gap-1">Open <ChevronRight size={12} /></span>
            </Link>
          ))}
        </div>
      </section>

      <section className="py-16 bg-[#0A0A0A]">
        <div className="container-site">
          <h2 className="section-heading text-white mb-6">Vertical baler wire finder</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {BALER_SIZES.map((baler) => (
              <Link key={baler.id} href={`/wire/by-baler/${baler.id}`} className="card-dark border-[#39FF14]/25">
                <div className="text-3xl font-black text-[#39FF14] mb-2">{baler.label}</div>
                <h3 className="text-white font-bold mb-2">{baler.title}</h3>
                <p className="text-sm text-gray-400">{baler.summary}</p>
              </Link>
            ))}
          </div>
          <p className="text-sm text-gray-500 mt-6">
            Need help matching a label? Call {BRAND.phoneDisplay} or use <Link href="/wire/find-my-wire" className="text-[#39FF14] hover:underline">Find My Wire</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
