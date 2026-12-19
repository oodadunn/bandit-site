import type { Metadata } from "next";
import WireCatalog from "@/components/WireCatalog";
import WireQuoteBuilder from "@/components/WireQuoteBuilder";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export const metadata: Metadata = {
  title: "Single-Loop Galvanized Bale Ties — 118 SKUs",
  description: "Filter galvanized single-loop bale ties by gauge, length, and ties per bundle. Bundle weights and gaylord quantities included. Quote on request.",
  alternates: { canonical: "/wire/order" },
};

export default async function WireOrderPage({
  searchParams,
}: {
  searchParams: Promise<{ sku?: string; gauge?: string; length?: string; count?: string }>;
}) {
  const params = await searchParams;
  const gauge = params.gauge ? Number(params.gauge) : null;
  const length = params.length ? Number(params.length) : null;
  const count = params.count ? Number(params.count) : null;

  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site">
        <div className="badge-green mb-4">Single-Loop Bale Ties</div>
        <h1 className="text-4xl font-black text-white mb-3">Galvanized single-loop catalog</h1>
        <p className="text-gray-400 max-w-2xl mb-8">
          All {WIRE_CATALOG.length} SKUs with gauge, length, ties per bundle, bundle weight, and gaylord / pallet quantity. Pricing stays quote-on-request until live checkout is enabled.
        </p>
        <WireCatalog
          initialGauge={Number.isFinite(gauge) ? gauge : null}
          initialLength={Number.isFinite(length) ? length : null}
          initialCount={Number.isFinite(count) ? count : null}
        />
        <div className="mt-16">
          <h2 className="text-2xl font-black text-white mb-4">Build a quote request</h2>
          <WireQuoteBuilder initialSku={params.sku} />
        </div>
      </div>
    </div>
  );
}
