import Link from "next/link";
import { ChevronRight, Package, RefreshCw, Ruler, Search } from "lucide-react";
import ImageSlot from "@/components/ImageSlot";
import { BALER_SIZES } from "@/lib/baler-match";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export default function HomePage() {
  return (
    <>
      <section className="relative bg-[#0A0A0A] overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: "linear-gradient(#39FF14 1px, transparent 1px), linear-gradient(90deg, #39FF14 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />
        <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-[#39FF14]/5 rounded-full blur-[120px] pointer-events-none" />

        <div className="container-site relative py-16 lg:py-24">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="badge-green mb-6">Bandit Wire · Single-loop bale ties</div>
              <h1 className="text-5xl sm:text-6xl font-black text-white leading-none tracking-tight mb-6">
                The right wire.{" "}
                <span className="text-[#39FF14]">On the floor when you need it.</span>
              </h1>
              <p className="text-lg text-gray-400 mb-8 max-w-xl leading-relaxed">
                Shop {WIRE_CATALOG.length} galvanized single-loop SKUs by baler size, gauge, or length. Existing customers can reorder or manage recurring delivery without starting over.
              </p>
              <div className="flex flex-col sm:flex-row flex-wrap gap-3">
                <Link href="/wire/order" className="btn-primary w-full sm:w-auto">
                  Shop single-loop ties <ChevronRight size={16} />
                </Link>
                <Link href="/reorder" className="btn-ghost-green w-full sm:w-auto text-center">
                  Quick Reorder / Manage Recurring Delivery
                </Link>
              </div>
            </div>
            <div className="relative">
              <img
                src="/wire/galvanized-tie-bundle-approved.png"
                alt="Galvanized single-loop bale tie bundle"
                className="w-full max-w-lg mx-auto drop-shadow-[0_0_40px_rgba(57,255,20,0.15)]"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="py-16 bg-[#050505]">
        <div className="container-site grid lg:grid-cols-2 gap-6">
          <div className="card-dark">
            <div className="badge-green mb-4">New buyers</div>
            <h2 className="text-2xl font-black text-white mb-3">Find your wire in two clicks</h2>
            <p className="text-sm text-gray-400 mb-6">
              Start with baler size if that is all you know, or match the gauge and length on your current bundle label.
            </p>
            <div className="grid sm:grid-cols-2 gap-3 mb-6">
              {BALER_SIZES.map((baler) => (
                <Link
                  key={baler.id}
                  href={`/wire/by-baler/${baler.id}`}
                  className="rounded-xl border border-[#39FF14]/30 bg-[#39FF14]/5 p-4 hover:border-[#39FF14] transition-colors"
                >
                  <ImageSlot slot={baler.imageSlot} className="mb-3" />
                  <div className="text-2xl font-black text-[#39FF14]">{baler.label}</div>
                  <div className="text-sm text-white font-semibold mt-1">{baler.title}</div>
                  <div className="text-xs text-gray-400 mt-2">{baler.summary}</div>
                </Link>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/wire/order?gauge=14" className="btn-secondary text-xs">
                <Search size={14} /> Shop by gauge
              </Link>
              <Link href="/wire/order?length=14" className="btn-secondary text-xs">
                <Ruler size={14} /> Shop by length
              </Link>
            </div>
          </div>

          <div className="card-dark border-[#39FF14]/30">
            <div className="badge-green mb-4">Existing customers</div>
            <h2 className="text-2xl font-black text-white mb-3">Quick Reorder / Manage Recurring Delivery</h2>
            <p className="text-sm text-gray-400 mb-6">
              Repeat the last wire selection, change quantities, or set Bi-Weekly, Monthly, Quarterly, or Custom auto-delivery. We email you 1 week before every shipment so you can postpone with one click.
            </p>
            <div className="space-y-3 mb-6">
              {[
                { icon: RefreshCw, text: "Reload your last SKUs and bundle counts" },
                { icon: Package, text: "Keep gaylord quantities and bundle weights visible" },
              ].map((row) => (
                <div key={row.text} className="flex items-center gap-3 text-sm text-gray-300">
                  <row.icon size={16} className="text-[#39FF14]" />
                  {row.text}
                </div>
              ))}
            </div>
            <Link href="/reorder" className="btn-primary">
              Open Quick Reorder
            </Link>
          </div>
        </div>
      </section>

      <section className="py-20 bg-[#0A0A0A]">
        <div className="container-site">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <div className="badge-green mb-3">Shop Wire</div>
              <h2 className="section-heading text-white">Three ways to buy wire</h2>
            </div>
            <Link href="/wire" className="text-sm text-[#39FF14] hover:underline">View all wire</Link>
          </div>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { href: "/wire/order", title: "Single-Loop Bale Ties", desc: "118 galvanized SKUs with gauge, length, ties per bundle, weight, and gaylord quantity." },
              { href: "/wire/stump", title: "Stump / Auto-Tie Wire", desc: "High tensile and black annealed ~1,800 lb spools for horizontal auto-tie balers.", slot: "horizontal-autotie-stump" as const },
              { href: "/wire/by-baler", title: "Wire by Baler Size", desc: "Start with 60×30 or 72×30 vertical balers and land on matching single-loop ties." },
            ].map((card) => (
              <Link key={card.href} href={card.href} className="card-dark hover:border-[#39FF14]/40 transition-colors">
                {"slot" in card && card.slot ? <ImageSlot slot={card.slot} className="mb-4" /> : null}
                <h3 className="font-bold text-white mb-2">{card.title}</h3>
                <p className="text-sm text-gray-400 leading-relaxed mb-4">{card.desc}</p>
                <span className="text-xs text-[#39FF14] font-medium flex items-center gap-1">
                  Open <ChevronRight size={12} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-[#050505]">
        <div className="container-site card-dark flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <h2 className="text-2xl font-black text-white mb-2">Shop published retail prices or request a quote</h2>
            <p className="text-sm text-gray-400 max-w-xl">
              Single-loop catalog prices are $1.90/lb under a full pallet and $1.76/lb at full-pallet quantity, before freight. Checkout with card or ACH, or request a quote for custom freight, stump wire, or multi-pallet orders.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/wire/order" className="btn-primary">Shop catalog</Link>
            <Link href="/quote" className="btn-secondary">Get a Quote</Link>
          </div>
        </div>
      </section>
    </>
  );
}
