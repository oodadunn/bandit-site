import type { Metadata } from "next";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import Reveal from "@/components/Reveal";
import { BALER_SIZES } from "@/lib/baler-match";
import { WIRE_CATALOG } from "@/lib/wire-catalog";
import { BRAND } from "@/lib/brand";
import { BANDIT_PHOTOS } from "@/lib/images";
import { BoxWireIcon, SingleLoopTieIcon, StumpWireIcon, VerticalBalerIcon } from "@/components/bandit-icons";

export const metadata: Metadata = {
  title: "Shop Baling Wire — Single-Loop Ties, Stump Wire & Baler Match",
  description:
    "Browse 118 galvanized single-loop bale tie SKUs, stump / auto-tie spools, and wire matched to 48×30, 60×30, and 72×30 vertical balers.",
  alternates: { canonical: "/wire" },
};

const CARDS = [
  {
    href: "/wire/order",
    title: "Single-Loop Bale Ties",
    desc: "Filter by gauge, length, and ties per bundle. Bundle and pallet prices stay visible.",
    photo: BANDIT_PHOTOS.singleLoopBundle,
    Icon: SingleLoopTieIcon,
  },
  {
    href: "/wire/stump",
    title: "Stump / Auto-Tie Wire",
    desc: "11 & 12 GA high tensile and 10 & 11 GA black annealed spools for horizontal auto-tie balers.",
    photo: BANDIT_PHOTOS.standStumpSpool,
    Icon: StumpWireIcon,
  },
  {
    href: "/wire/box",
    title: "Auto-Tie Box Wire",
    desc: "10, 11, and 12 GA black annealed 50 lb and 100 lb cartons, ordered by carton or full skid.",
    photo: BANDIT_PHOTOS.horizontalAutotie,
    Icon: BoxWireIcon,
  },
  {
    href: "/wire/by-baler",
    title: "Wire by Baler Size",
    desc: "48×30, 60×30, and 72×30 vertical balers, plus OEM compatibility tables.",
    photo: BANDIT_PHOTOS.baler60x30,
    Icon: VerticalBalerIcon,
  },
];

export default function WirePage() {
  return (
    <>
      <section className="bg-[var(--bg-primary)] py-16">
        <div className="container-site">
          <p className="badge-green mb-4">Shop Wire</p>
          <h1 className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] mb-4">Baling wire, without the scavenger hunt.</h1>
          <p className="text-[var(--text-secondary)] max-w-2xl mb-8">
            {WIRE_CATALOG.length} galvanized single-loop SKUs, stump wire for auto-tie balers, and a guided path if you only know your baler size.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/wire/order" className="btn-primary">
              Browse single-loop ties
              <span className="btn-arrow-icon" aria-hidden>
                →
              </span>
            </Link>
            <Link href="/reorder" className="btn-ghost-green">
              Quick Reorder
              <span className="btn-arrow-icon" aria-hidden>
                →
              </span>
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16 bg-[var(--bg-secondary)]">
          <div className="container-site grid md:grid-cols-2 xl:grid-cols-4 gap-6">
          {CARDS.map((card, index) => (
            <Reveal key={card.href} delay={index * 80}>
              <Link href={card.href} className="media-card group min-w-0 overflow-hidden">
                <CoverImage src={card.photo.src} alt={card.photo.alt} sizes="(min-width: 768px) 30vw, 90vw" className="media-frame rounded-xl" zoom />
                <h2 className="font-display text-xl text-[var(--text-primary)] mt-4 flex items-center gap-2">
                  <card.Icon size={22} className="shrink-0 text-[var(--text-secondary)]" />
                  {card.title}
                  <span className="card-arrow" aria-hidden>
                    →
                  </span>
                </h2>
                <p className="text-sm text-[var(--text-secondary)] mt-2">{card.desc}</p>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="py-16 bg-[var(--bg-primary)]">
        <div className="container-site">
          <Reveal>
            <h2 className="section-heading text-[var(--text-primary)] mb-6">Vertical baler wire finder</h2>
          </Reveal>
          <div className="grid md:grid-cols-3 gap-6">
            {BALER_SIZES.map((baler, index) => (
              <Reveal key={baler.id} delay={index * 80}>
                <Link href={`/wire/by-baler/${baler.id}`} className="media-card group min-w-0 overflow-hidden">
                  <CoverImage
                    src={baler.id === "72x30" ? BANDIT_PHOTOS.baler72x30.src : BANDIT_PHOTOS.baler60x30.src}
                    alt={baler.id === "72x30" ? BANDIT_PHOTOS.baler72x30.alt : BANDIT_PHOTOS.baler60x30.alt}
                    sizes="(min-width: 768px) 45vw, 90vw"
                    className="media-frame rounded-xl"
                    zoom
                  />
                  <div className="font-display text-3xl text-[var(--green-accent)] mt-4">{baler.label}</div>
                  <h3 className="text-[var(--text-primary)] font-semibold mt-1">
                    {baler.title}
                    <span className="card-arrow" aria-hidden>
                      →
                    </span>
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-2">{baler.summary}</p>
                </Link>
              </Reveal>
            ))}
          </div>
          <p className="text-sm text-[var(--text-tertiary)] mt-6">
            Need help matching a label? Call {BRAND.phoneDisplay} or use <Link href="/wire/find-my-wire" className="text-[var(--green-accent)] underline">Find My Wire</Link>.
          </p>
        </div>
      </section>
    </>
  );
}
