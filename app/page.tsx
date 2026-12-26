import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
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
    href: "/wire/by-baler/60x30",
    title: "60×30 Vertical",
    line: "Typical: 14 ft single-loop ties",
    photo: BANDIT_PHOTOS.baler60x30,
  },
  {
    href: "/wire/by-baler/72x30",
    title: "72×30 Vertical",
    line: "Typical: 14 ft ties, 5–6 strands per bale",
    photo: BANDIT_PHOTOS.baler72x30,
  },
  {
    href: "/wire/stump",
    title: "Horizontal Auto-Tie & Stump",
    line: "11–12 ga box or carrier wire",
    photo: BANDIT_PHOTOS.horizontalAutotie,
  },
  {
    href: "/wire/find-my-wire",
    title: "Not sure? Find My Wire",
    line: "Three guided steps to the right SKU",
    photo: BANDIT_PHOTOS.singleLoopBundle,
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
        <div className="relative hidden lg:block w-full aspect-[16/9]">
          <Image
            src={BANDIT_PHOTOS.hero.src}
            alt={BANDIT_PHOTOS.hero.alt}
            fill
            priority
            sizes="100vw"
            className="object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/45 to-transparent" />
          <div className="absolute inset-0 z-10 container-site flex items-center">
            <div className="min-w-0 max-w-[42%]">
              <p className="badge-green mb-5">Bandit Wire</p>
              <h1 className="font-display text-[2.75rem] xl:text-5xl text-[#FFFFFF] leading-[0.95] mb-5 text-balance">
                The right wire. On the floor when you need it.
              </h1>
              <p className="text-[#FFFFFF]/85 mb-8 max-w-xl leading-relaxed">
                Galvanized single-loop bale ties matched to your baler, with quick reorder and recurring delivery.
              </p>
              <div className="flex flex-row flex-wrap gap-3">
                <Link href="/wire/order" className="btn-primary">
                  {directCheckout ? "Shop single-loop ties" : QUOTE_CTA_LABEL}
                </Link>
                <Link
                  href="/reorder"
                  className="btn-secondary !border-[#FFFFFF] !text-[#FFFFFF] hover:!bg-[#FFFFFF] hover:!text-[#111111]"
                >
                  Quick Reorder
                </Link>
              </div>
            </div>
          </div>
        </div>
        <div className="lg:hidden">
          <div className="container-site pt-10 pb-6">
            <p className="badge-green mb-4">Bandit Wire</p>
            <h1 className="font-display text-4xl sm:text-5xl text-[var(--text-primary)] leading-[0.95] mb-4 text-balance">
              The right wire. On the floor when you need it.
            </h1>
            <p className="text-[var(--text-secondary)] mb-6 max-w-xl leading-relaxed">
              Galvanized single-loop bale ties matched to your baler, with quick reorder and recurring delivery.
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-3">
              <Link href="/wire/order" className="btn-primary w-full sm:w-auto">
                {directCheckout ? "Shop single-loop ties" : QUOTE_CTA_LABEL}
              </Link>
              <Link href="/reorder" className="btn-secondary w-full sm:w-auto">
                Quick Reorder
              </Link>
            </div>
          </div>
          <div className="relative aspect-[16/9] overflow-hidden min-w-0">
            <Image
              src={BANDIT_PHOTOS.hero.src}
              alt={BANDIT_PHOTOS.hero.alt}
              fill
              priority
              sizes="100vw"
              className="object-cover object-center"
            />
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-[var(--bg-primary)]">
        <div className="container-site">
          <p className="badge-green mb-3">Shop by baler</p>
          <h2 className="section-heading text-[var(--text-primary)] mb-8">Find the wire that matches the machine</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {BALER_CARDS.map((card) => (
              <Link key={card.href} href={card.href} className="min-w-0 overflow-hidden group">
                <CoverImage
                  src={card.photo.src}
                  alt={card.photo.alt}
                  sizes="(min-width: 1024px) 22vw, (min-width: 640px) 45vw, 90vw"
                  className="rounded-xl"
                />
                <h3 className="font-display text-xl text-[var(--text-primary)] mt-4">{card.title}</h3>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{card.line}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="container-site py-6 grid grid-cols-2 lg:grid-cols-4 gap-4">
          {trust.map((item) => (
            <div key={item} className="text-center text-xs sm:text-sm uppercase tracking-[0.14em] text-[var(--text-primary)] font-semibold">
              {item}
            </div>
          ))}
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-[var(--bg-primary)]">
        <div className="container-site grid lg:grid-cols-2 gap-10 items-center min-w-0">
          <CoverImage
            src={BANDIT_PHOTOS.palletShipping.src}
            alt={BANDIT_PHOTOS.palletShipping.alt}
            sizes="(min-width: 1024px) 46vw, 90vw"
            className="rounded-xl"
          />
          <div className="min-w-0">
            <p className="badge-green mb-4">Existing customers</p>
            <h2 className="section-heading text-[var(--text-primary)] mb-4">Quick Reorder & Recurring Delivery</h2>
            <p className="text-[var(--text-secondary)] leading-relaxed mb-6">
              Reload the last SKUs and bundle counts, change quantities, or set Bi-Weekly, Monthly, Quarterly, or Custom auto-delivery.
              We email you 1 week before every shipment — postpone or skip with one click.
            </p>
            <Link href="/reorder" className="btn-primary">
              Open Quick Reorder
            </Link>
          </div>
        </div>
      </section>

      <section className="py-16 lg:py-20 bg-[var(--bg-secondary)]">
        <div className="container-site">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="badge-green mb-3">Educate</p>
              <h2 className="section-heading text-[var(--text-primary)]">Wire & Baler Guides</h2>
            </div>
            <Link href="/resources" className="text-sm uppercase tracking-[0.12em] text-[var(--green-accent)] font-semibold">
              All guides
            </Link>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {HOME_GUIDES.map((guide, index) => (
              <Link key={guide.href} href={guide.href} className="min-w-0 overflow-hidden">
                <CoverImage
                  src={GUIDE_PHOTOS[index].src}
                  alt={GUIDE_PHOTOS[index].alt}
                  sizes="(min-width: 768px) 30vw, 90vw"
                  className="rounded-xl"
                />
                <h3 className="font-display text-xl text-[var(--text-primary)] mt-4">{guide.title}</h3>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{guide.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-16 bg-[var(--bg-primary)]">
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
            <Link href="/wire/order" className="btn-primary">{directCheckout ? "Shop catalog" : QUOTE_CTA_LABEL}</Link>
            <Link href="/quote" className="btn-secondary">{directCheckout ? "Get a Quote" : "Get Freight-Included Quote"}</Link>
          </div>
        </div>
      </section>
    </>
  );
}
