import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import Reveal from "@/components/Reveal";
import HomeWireCalculator from "@/components/HomeWireCalculator";
import NationwideCoverageMap from "@/components/NationwideCoverageMap";
import {
  HorizontalAutoTieBalerIcon,
  SingleLoopTieIcon,
  VerticalBalerIcon,
} from "@/components/bandit-icons";
import TrustMarquee from "@/components/TrustMarquee";
import { BANDIT_PHOTOS } from "@/lib/images";
import { GUIDES, SITE_FAQS } from "@/lib/education";
import { breadcrumbJsonLd, chooseWireHowToJsonLd, faqJsonLd } from "@/lib/jsonld";
import { isDirectCheckoutEnabled, QUOTE_CTA_LABEL } from "@/lib/direct-checkout";

export const metadata: Metadata = {
  title: "Bandit Wire — Single-Loop Bale Ties & Recurring Delivery",
  description:
    "Shop galvanized single-loop bale ties by gauge, length, or baler size. Quick reorder and auto-delivery for existing customers. Bandit Wire LLC. Ships Nationwide from Regional Warehouses.",
  alternates: { canonical: "/" },
};

const BALER_CARDS = [
  {
    href: "/wire/by-baler",
    title: "Vertical Balers",
    line: "Single-loop bale ties for 48×30, 60×30, and 72×30",
    photo: BANDIT_PHOTOS.baler60x30,
    Icon: VerticalBalerIcon,
  },
  {
    href: "/wire/stump",
    title: "Horizontal Balers",
    line: "Box wire, stump wire & hi-tensile carrier wire",
    photo: BANDIT_PHOTOS.horizontalAutotie,
    Icon: HorizontalAutoTieBalerIcon,
  },
  {
    href: "/wire/find-my-wire",
    title: "Not sure? Find your wire",
    line: "Three guided steps to the right SKU",
    photo: BANDIT_PHOTOS.singleLoopBundle,
    Icon: SingleLoopTieIcon,
  },
];

const TRUST_CHECKOUT = [
  "Nationwide Freight",
  "Card & ACH via Stripe",
  "Tax-Exempt B2B Checkout",
  "Galvanized Single-Loop Ties",
];

const TRUST_QUOTE = [
  "Nationwide LTL Freight",
  "Freight-Included Quotes",
  "Tax-Exempt B2B Orders",
  "Galvanized Single-Loop Ties",
];

const HOME_GUIDES = GUIDES.filter((g) =>
  [
    "/resources/wire-gauge-chart",
    "/resources/how-to-measure-baling-wire",
    "/resources/single-loop-vs-double-loop",
  ].includes(g.href)
);

const GUIDE_PHOTOS = [
  BANDIT_PHOTOS.singleLoopBundle,
  BANDIT_PHOTOS.baler60x30,
  BANDIT_PHOTOS.baler72x30,
];

export default function HomePage() {
  const directCheckout = isDirectCheckoutEnabled();
  const trust = directCheckout ? TRUST_CHECKOUT : TRUST_QUOTE;
  return (
    <>
      <JsonLd data={breadcrumbJsonLd([{ name: "Home", path: "/" }])} />
      <JsonLd data={faqJsonLd(SITE_FAQS.slice(0, 6))} />
      <JsonLd data={chooseWireHowToJsonLd()} />
      <section className="relative bg-[var(--bg-primary)] overflow-hidden">
        <div className="relative lg:aspect-[16/9] lg:min-h-[520px] lg:max-h-[760px] w-full">
          <div className="absolute inset-0 hidden lg:block overflow-hidden">
            <Image
              src={BANDIT_PHOTOS.hero.src}
              alt={BANDIT_PHOTOS.hero.alt}
              fill
              priority
              sizes="100vw"
              className="hero-kenburns object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[var(--bg-primary)] via-[var(--bg-primary)]/88 to-transparent" />
          </div>
          <div className="relative z-10 container-site pt-8 pb-6 lg:h-full lg:flex lg:items-center lg:py-0">
            <div className="min-w-0 lg:max-w-[44%]">
              <h1 className="hero-enter hero-enter-1 font-display text-[2.35rem] sm:text-5xl lg:text-[3.15rem] xl:text-[3.45rem] text-[var(--text-primary)] leading-[0.92] mb-4 lg:mb-5 text-balance">
                The right wire. On the floor when you need it.
              </h1>
              <p className="hero-enter hero-enter-2 text-[var(--text-secondary)] mb-6 lg:mb-8 max-w-xl leading-relaxed text-base sm:text-lg">
                Galvanized single-loop bale ties matched to your baler, with quick reorder and recurring delivery.
              </p>
              <div className="hero-enter hero-enter-3 flex flex-col sm:flex-row flex-wrap gap-3">
                <Link href="/wire/order" className="btn-primary w-full sm:w-auto">
                  {directCheckout ? "Shop single-loop ties" : QUOTE_CTA_LABEL}
                  <span className="btn-arrow-icon" aria-hidden>
                    →
                  </span>
                </Link>
                <Link href="/reorder" className="btn-secondary w-full sm:w-auto bg-white/70">
                  Quick Reorder
                  <span className="btn-arrow-icon" aria-hidden>
                    →
                  </span>
                </Link>
              </div>
            </div>
          </div>
          <div className="relative aspect-[16/9] overflow-hidden min-w-0 lg:hidden">
            <Image
              src={BANDIT_PHOTOS.hero.src}
              alt={BANDIT_PHOTOS.hero.alt}
              fill
              priority
              sizes="100vw"
              className="hero-kenburns object-cover object-[72%_center]"
            />
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-[var(--bg-primary)]">
        <div className="container-site">
          <Reveal>
            <p className="badge-green mb-3">Shop by baler</p>
            <h2 className="section-heading text-[var(--text-primary)] mb-8">Find the wire that matches the machine</h2>
          </Reveal>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {BALER_CARDS.map((card, index) => (
              <Reveal key={card.href} delay={index * 80}>
                <Link href={card.href} className="media-card group min-w-0 overflow-hidden">
                  <CoverImage
                    src={card.photo.src}
                    alt={card.photo.alt}
                    sizes="(min-width: 768px) 30vw, 90vw"
                    className="media-frame rounded-xl"
                    imageClassName="object-cover object-center"
                    zoom
                  />
                  <h3 className="font-display text-xl text-[var(--text-primary)] mt-4 flex items-center gap-2">
                    <card.Icon size={22} className="shrink-0 text-[var(--text-secondary)]" />
                    {card.title}
                    <span className="card-arrow" aria-hidden>
                      →
                    </span>
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">{card.line}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 pb-28 lg:pb-20 bg-[var(--bg-secondary)]" id="wire-calculator">
        <div className="container-site">
          <Reveal>
            <p className="badge-green mb-3">Wire calculator</p>
            <h2 className="section-heading text-[var(--text-primary)] mb-3">Match the wire and monthly burn in three steps</h2>
            <p className="text-[var(--text-secondary)] max-w-2xl mb-8">
              Pick the baler, confirm the machine class, and set weekly bale count. The panel recommends a live catalog SKU, monthly bundle burn, and a delivered-quote quantity before freight.
            </p>
          </Reveal>
          <Reveal delay={80}>
            <HomeWireCalculator />
          </Reveal>
        </div>
      </section>

      <section className="border-y border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <TrustMarquee items={trust} />
      </section>

      <NationwideCoverageMap />

      <section className="py-16 lg:py-20 bg-[var(--bg-primary)]">
        <div className="container-site grid lg:grid-cols-2 gap-10 items-center min-w-0">
          <Reveal>
            <CoverImage
              src={BANDIT_PHOTOS.palletShipping.src}
              alt={BANDIT_PHOTOS.palletShipping.alt}
              sizes="(min-width: 1024px) 46vw, 90vw"
              className="media-frame rounded-xl"
            />
          </Reveal>
          <Reveal delay={80}>
            <div className="min-w-0">
              <p className="badge-green mb-4">Existing customers</p>
              <h2 className="section-heading text-[var(--text-primary)] mb-4">Quick Reorder & Recurring Delivery</h2>
              <p className="text-[var(--text-secondary)] leading-relaxed mb-6">
                Reload the last SKUs and bundle counts, change quantities, or set Bi-Weekly, Monthly, Quarterly, or Custom auto-delivery.
                We email you 1 week before every shipment — postpone or skip with one click.
              </p>
              <Link href="/reorder" className="btn-primary">
                Open Quick Reorder
                <span className="btn-arrow-icon" aria-hidden>
                  →
                </span>
              </Link>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-[var(--bg-secondary)]">
        <div className="container-site">
          <Reveal>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
              <div>
                <p className="badge-green mb-3">Educate</p>
                <h2 className="section-heading text-[var(--text-primary)]">Wire & Baler Guides</h2>
              </div>
              <Link href="/resources" className="group inline-flex items-center text-sm uppercase tracking-[0.12em] text-[var(--green-accent)] font-semibold">
                All guides
                <span className="card-arrow" aria-hidden>
                  →
                </span>
              </Link>
            </div>
          </Reveal>
          <div className="grid md:grid-cols-3 gap-6">
            {HOME_GUIDES.map((guide, index) => (
              <Reveal key={guide.href} delay={index * 80}>
                <Link href={guide.href} className="media-card group min-w-0 overflow-hidden">
                  <CoverImage
                    src={GUIDE_PHOTOS[index].src}
                    alt={GUIDE_PHOTOS[index].alt}
                    sizes="(min-width: 768px) 30vw, 90vw"
                    className="media-frame rounded-xl"
                    zoom
                  />
                  <h3 className="font-display text-xl text-[var(--text-primary)] mt-4">
                    {guide.title}
                    <span className="card-arrow" aria-hidden>
                      →
                    </span>
                  </h3>
                  <p className="text-sm text-[var(--text-secondary)] mt-1">{guide.desc}</p>
                </Link>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-[var(--bg-primary)]">
        <Reveal>
          <div className="container-site flex flex-col lg:flex-row lg:items-center justify-between gap-6 min-w-0">
            <div className="min-w-0">
              <h2 className="section-heading text-[var(--text-primary)] mb-2">Published bundle and pallet prices</h2>
              <p className="text-sm text-[var(--text-secondary)] max-w-xl">
                {directCheckout
                  ? "Single-loop catalog prices are published per bundle and per full pallet, before freight. Checkout with card or ACH, or request a quote for custom freight, stump wire, or multi-pallet orders."
                  : "Single-loop catalog prices are published per bundle and per full pallet, before freight. Wire ships via LTL freight. Request a fast freight-included quote and we will confirm the delivered total to your loading dock, or with liftgate delivery if you don't have a dock or forklift."}
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/wire/order" className="btn-primary">
                {directCheckout ? "Shop catalog" : QUOTE_CTA_LABEL}
                <span className="btn-arrow-icon" aria-hidden>
                  →
                </span>
              </Link>
              <Link href="/quote" className="btn-secondary">
                {directCheckout ? "Get a Quote" : "Get Freight-Included Quote"}
                <span className="btn-arrow-icon" aria-hidden>
                  →
                </span>
              </Link>
            </div>
          </div>
        </Reveal>
      </section>
    </>
  );
}
