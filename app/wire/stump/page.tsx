import type { Metadata } from "next";
import Link from "next/link";
import ImageSlot from "@/components/ImageSlot";
import JsonLd from "@/components/JsonLd";
import { STUMP_SPOOLS } from "@/lib/wire-catalog";
import { breadcrumbJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  title: "Stump Wire & Horizontal Auto-Tie Spools",
  description: "11 GA and 12 GA high tensile spools and 10 GA and 11 GA black annealed spools, about 1,800 lb, with fast quote requests.",
  alternates: { canonical: "/wire/stump" },
};

export default function StumpWirePage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop Wire", path: "/wire" }, { name: "Stump wire", path: "/wire/stump" }])} />
      <div className="container-site">
        <div className="grid lg:grid-cols-2 gap-8 items-center mb-10">
          <div>
            <div className="badge-green mb-4">Stump / Auto-Tie Wire</div>
            <h1 className="text-4xl font-black text-white mb-4">Horizontal auto-tie spools</h1>
            <p className="text-gray-400">
              Continuous stump wire for automatic horizontal balers, typically 10–12 ga. Request a quote with your baler make, model, and current spool spec.
            </p>
          </div>
          <ImageSlot slot="horizontal-autotie-stump" />
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {STUMP_SPOOLS.map((spool) => (
            <div key={spool.id} className="card-dark">
              <div className="text-xs font-mono text-[#39FF14] mb-2">{spool.id}</div>
              <h2 className="text-xl font-bold text-white mb-2">{spool.name}</h2>
              <p className="text-sm text-gray-400 mb-4">
                {spool.finish} · {spool.gauge} gauge · about {spool.weightLb.toLocaleString()} lb spool
              </p>
              <Link href={`/quote?service=stump&sku=${spool.id}`} className="btn-ghost-green text-sm">
                Request a quote
              </Link>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
