import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import { OemTablesForBaler } from "@/components/OemCompatibilityTable";
import { BOX_WIRE, STUMP_SPOOLS } from "@/lib/wire-catalog";
import { BANDIT_PHOTOS } from "@/lib/images";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { BoxWireIcon, HorizontalAutoTieBalerIcon, StumpWireIcon } from "@/components/bandit-icons";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

export const metadata: Metadata = {
  title: "Stump Wire & Horizontal Auto-Tie Spools",
  description: "11 GA and 12 GA high tensile spools and 10 GA and 11 GA black annealed spools, about 1,800 lb, with OEM compatibility for Marathon, Max-Pak, and Cram-A-Lot auto-tie balers.",
  alternates: { canonical: "/wire/stump" },
};

export default function StumpWirePage() {
  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }, { name: "Shop Wire", path: "/wire" }, { name: "Stump wire", path: "/wire/stump" }])} />
      <div className="container-site space-y-10">
        <div className="grid lg:grid-cols-2 gap-8 items-center min-w-0">
          <div className="min-w-0">
            <p className="badge-green mb-4">Stump / Auto-Tie Wire</p>
            <h1 className="font-display text-4xl text-[var(--text-primary)] mb-4 flex items-center gap-3">
              <HorizontalAutoTieBalerIcon size={32} className="text-[var(--text-secondary)]" />
              Horizontal auto-tie spools
            </h1>
            <p className="text-[var(--text-secondary)]">
              Continuous stump wire for automatic horizontal balers, typically 10–12 ga. Request a quote with your baler make, model, and current spool spec.
            </p>
          </div>
          <CoverImage
            src={BANDIT_PHOTOS.horizontalAutotie.src}
            alt={BANDIT_PHOTOS.horizontalAutotie.alt}
            aspect={BANDIT_PHOTOS.horizontalAutotie.aspect}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
            priority
          />
        </div>
        <OemTablesForBaler size="stump" />
        <div className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
          <BoxWireIcon size={22} />
          <span>Box wire</span>
          <span className="text-[var(--text-tertiary)]">·</span>
          <StumpWireIcon size={22} />
          <span>Stump / carrier spools</span>
        </div>
        <div className="grid md:grid-cols-2 gap-4">
          {BOX_WIRE.map((box) => (
            <div key={box.id} className="card-dark min-w-0">
              <div className="text-xs uppercase tracking-[0.14em] text-[var(--green-accent)] mb-2">{box.id}</div>
              <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2 flex items-center gap-2">
                <BoxWireIcon size={22} className="text-[var(--text-secondary)]" />
                {box.name}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mb-4 flex flex-wrap items-center gap-2">
                <WireGaugeIndicator gauge={box.gauge} />
                <span>
                  · {box.finish} · about {box.weightLb.toLocaleString()} lb box
                </span>
              </p>
              <Link href={`/quote?service=box&sku=${box.id}`} className="btn-ghost-green text-sm">
                Request a quote
              </Link>
            </div>
          ))}
          {STUMP_SPOOLS.map((spool) => (
            <div key={spool.id} className="card-dark min-w-0">
              <div className="text-xs uppercase tracking-[0.14em] text-[var(--green-accent)] mb-2">{spool.id}</div>
              <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2 flex items-center gap-2">
                <StumpWireIcon size={22} className="text-[var(--text-secondary)]" />
                {spool.name}
              </h2>
              <p className="text-sm text-[var(--text-secondary)] mb-4 flex flex-wrap items-center gap-2">
                <WireGaugeIndicator gauge={spool.gauge} />
                <span>
                  · {spool.finish} · about {spool.weightLb.toLocaleString()} lb spool
                </span>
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
