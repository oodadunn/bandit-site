import type { Metadata } from "next";
import Link from "next/link";
import { Phone } from "lucide-react";
import CoverImage from "@/components/CoverImage";
import JsonLd from "@/components/JsonLd";
import Reveal from "@/components/Reveal";
import WireQuoteBuilder from "@/components/WireQuoteBuilder";
import { BRAND } from "@/lib/brand";
import { isDirectCheckoutEnabled } from "@/lib/direct-checkout";
import { BANDIT_PHOTOS } from "@/lib/images";
import { breadcrumbJsonLd } from "@/lib/jsonld";
import { ensurePublishedRetailRates } from "@/lib/published-retail";
import { quoteFamilyFromParams } from "@/lib/quote-products";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export const metadata: Metadata = {
  title: "Request a Freight-Included Wire Quote",
  description:
    "Request a Bandit Wire quote for galvanized single-loop bale ties, auto-tie box wire by carton or skid, or stand / stump / stem spools. We confirm the delivered LTL total before payment.",
  keywords: [
    "bale wire quote",
    "bale ties quote",
    "single-loop bale ties",
    "stump wire quote",
    "box wire quote",
    "freight-included quote",
  ],
  alternates: { canonical: "/quote" },
};

const TRUST_SIGNALS = [
  { label: "Nationwide LTL freight", desc: "Loading dock or liftgate delivery" },
  { label: "Quote before you pay", desc: "Freight-included total confirmed first" },
  { label: "Tax-exempt B2B orders", desc: "Exemption details captured with the request" },
];

export default async function QuotePage({
  searchParams,
}: {
  searchParams: Promise<{
    sku?: string;
    qty?: string;
    gauge?: string;
    length?: string;
    count?: string;
    service?: string;
    state?: string;
    zip?: string;
  }>;
}) {
  const params = await searchParams;
  const gauge = params.gauge ? Number(params.gauge) : null;
  const length = params.length ? Number(params.length) : null;
  const count = params.count ? Number(params.count) : null;
  const qty = params.qty ? Number(params.qty) : undefined;
  await ensurePublishedRetailRates();
  const directCheckout = isDirectCheckoutEnabled();
  const family = quoteFamilyFromParams({ service: params.service, sku: params.sku });
  const photo =
    family === "single-loop"
      ? BANDIT_PHOTOS.singleLoopBundle
      : family === "stump"
        ? BANDIT_PHOTOS.standStumpSpool
        : BANDIT_PHOTOS.horizontalAutotie;

  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "Home", path: "/" },
          { name: "Get a Quote", path: "/quote" },
        ])}
      />
      <div className="container-site max-w-7xl">
        <div className="grid lg:grid-cols-2 gap-10 items-start mb-10 min-w-0">
          <Reveal>
          <div className="space-y-4 min-w-0">
            <CoverImage
              src={photo.src}
              alt={photo.alt}
              aspect={photo.aspect}
              sizes="(min-width: 1024px) 46vw, 90vw"
              className="media-frame rounded-xl"
              priority
            />
            {family === "single-loop" ? (
              <CoverImage
                src={BANDIT_PHOTOS.horizontalAutotie.src}
                alt={BANDIT_PHOTOS.horizontalAutotie.alt}
                aspect={BANDIT_PHOTOS.horizontalAutotie.aspect}
                sizes="(min-width: 1024px) 46vw, 90vw"
                className="media-frame rounded-xl"
              />
            ) : (
              <CoverImage
                src={BANDIT_PHOTOS.palletShipping.src}
                alt={BANDIT_PHOTOS.palletShipping.alt}
                aspect={BANDIT_PHOTOS.palletShipping.aspect}
                sizes="(min-width: 1024px) 46vw, 90vw"
                className="media-frame rounded-xl"
              />
            )}
            <div className="grid sm:grid-cols-3 gap-3">
              {TRUST_SIGNALS.map((signal) => (
                <div key={signal.label} className="card-dark choice-tile">
                  <div className="font-semibold text-[var(--text-primary)] text-sm">{signal.label}</div>
                  <div className="text-xs text-[var(--text-tertiary)] mt-1">{signal.desc}</div>
                </div>
              ))}
            </div>
          </div>
          </Reveal>
          <Reveal delay={80}>
            <div className="min-w-0 lg:sticky lg:top-24">
              <p className="badge-green mb-4">Get a Quote</p>
              <h1 className="font-display text-3xl sm:text-4xl text-[var(--text-primary)] mb-3">
                Request a freight-included wire quote
              </h1>
              <p className="text-[var(--text-secondary)] mb-6">
                Choose {WIRE_CATALOG.length} galvanized single-loop SKUs, stand / stump / stem spools, or 50 lb and 100 lb auto-tie box wire cartons.
                Share the street address and whether you have a loading dock or need liftgate delivery. Standard LTL liftgates commonly max out around 2,500 lb, so dock-less buyers with a full pallet near that weight should order bundles, split the pallet, or confirm liftgate capacity.{" "}
                {directCheckout
                  ? "Then checkout with card or ACH, or request a delivered quote."
                  : "We confirm the delivered total, including LTL freight, before you pay."}{" "}
                Prefer the catalog view?{" "}
                <Link href="/wire/order" className="text-[var(--green-accent)] underline">
                  Browse single-loop ties
                </Link>
                .
              </p>
            </div>
          </Reveal>
        </div>
        <div className="mb-12 min-w-0" id="quote-builder">
          <WireQuoteBuilder
            initialSku={params.sku}
            initialQty={Number.isFinite(qty) ? qty : undefined}
            initialGauge={Number.isFinite(gauge) ? gauge : null}
            initialLength={Number.isFinite(length) ? length : null}
            initialCount={Number.isFinite(count) ? count : null}
            initialService={params.service}
            initialState={params.state}
            initialZip={params.zip}
            includeHorizontalWire
          />
        </div>

        <section className="grid sm:grid-cols-2 gap-6 max-w-3xl">
          <div className="card-dark">
            <div className="text-[#39FF14] text-xs font-mono font-bold mb-2 uppercase">Phone</div>
            <a href={`tel:${BRAND.phoneTel}`} className="text-2xl font-black text-white hover:text-[#39FF14] transition-colors font-mono">
              {BRAND.phoneDisplay}
            </a>
            <p className="text-xs text-gray-500 mt-2">Call with a SKU, spool spec, or baler make and model.</p>
          </div>
          <div className="card-dark">
            <div className="text-[#39FF14] text-xs font-mono font-bold mb-2 uppercase">Email</div>
            <a href="mailto:quotes@banditwire.com" className="text-lg font-bold text-white hover:text-[#39FF14] transition-colors break-all">
              quotes@banditwire.com
            </a>
            <p className="text-xs text-gray-500 mt-2">
              Orders:{" "}
              <a href="mailto:orders@banditwire.com" className="text-[var(--green-accent)] hover:underline">
                orders@banditwire.com
              </a>
            </p>
          </div>
        </section>

        <p className="text-sm text-[var(--text-tertiary)] mt-10">
          Need help matching a baler? Use{" "}
          <Link href="/wire/find-my-wire" className="text-[var(--green-accent)] underline">
            Find My Wire
          </Link>{" "}
          or call {BRAND.phoneDisplay}. Baler repair requests stay on{" "}
          <Link href="/services" className="text-[var(--green-accent)] underline">
            Services
          </Link>
          .
        </p>
        <a href={`tel:${BRAND.phoneTel}`} className="inline-flex items-center gap-2 mt-4 text-sm font-bold text-[var(--green-accent)] hover:underline">
          <Phone size={16} /> {BRAND.phoneDisplay}
        </a>
      </div>
    </div>
  );
}
