"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";

export type CalculatorSku = {
  sku: string;
  name: string;
  gaugeLabel: string;
  lengthLabel: string;
  tiesPerBundle: number;
  bundlesPerGaylord: number | null;
  underPalletUnitCents: number;
  fullPalletUnitCents: number | null;
};

function usd(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export default function CostPerBaleCalculator({ skus }: { skus: CalculatorSku[] }) {
  const [sku, setSku] = useState(skus.find((row) => row.sku === "BW-SL-14GV-14F-125")?.sku ?? skus[0]?.sku ?? "");
  const [tiesPerBale, setTiesPerBale] = useState("5");
  const [balesPerMonth, setBalesPerMonth] = useState("80");
  const selected = skus.find((row) => row.sku === sku) ?? skus[0];

  const result = useMemo(() => {
    if (!selected) return null;
    const ties = Math.max(1, Number(tiesPerBale) || 1);
    const bales = Math.max(1, Number(balesPerMonth) || 1);
    const tiesNeeded = ties * bales;
    const bundlesNeeded = Math.ceil(tiesNeeded / selected.tiesPerBundle);
    const orderQty = Math.max(MIN_BUNDLES_PER_SKU, bundlesNeeded);
    const usePallet =
      selected.bundlesPerGaylord != null &&
      selected.fullPalletUnitCents != null &&
      orderQty >= selected.bundlesPerGaylord;
    const unitCents = usePallet ? selected.fullPalletUnitCents! : selected.underPalletUnitCents;
    const costPerBaleCents = (ties / selected.tiesPerBundle) * unitCents;
    return {
      bundlesNeeded,
      orderQty,
      unitCents,
      usePallet,
      costPerBaleCents,
      monthlyCents: costPerBaleCents * bales,
    };
  }, [selected, tiesPerBale, balesPerMonth]);

  if (!selected || !result) return null;

  const quoteHref = `/quote?sku=${encodeURIComponent(selected.sku)}&qty=${result.orderQty}`;

  return (
    <div className="card-dark space-y-4">
      <label className="block text-sm">
        <span className="text-white font-semibold">Catalog SKU</span>
        <select
          className="mt-2 w-full rounded-lg bg-[#111] border border-[#1F2937] px-3 py-2 text-white"
          value={selected.sku}
          onChange={(event) => setSku(event.target.value)}
        >
          {skus.map((row) => (
            <option key={row.sku} value={row.sku}>
              {row.sku} · {row.gaugeLabel} ga · {row.lengthLabel} · {row.tiesPerBundle}/bundle
            </option>
          ))}
        </select>
      </label>
      <div className="grid sm:grid-cols-2 gap-4">
        <label className="block text-sm">
          <span className="text-white font-semibold">Ties per bale</span>
          <input
            type="number"
            min={1}
            max={12}
            value={tiesPerBale}
            onChange={(event) => setTiesPerBale(event.target.value)}
            onBlur={() => setTiesPerBale(String(Math.max(1, Number(tiesPerBale) || 1)))}
            className="mt-2 w-full rounded-lg bg-[#111] border border-[#1F2937] px-3 py-2 text-white"
          />
        </label>
        <label className="block text-sm">
          <span className="text-white font-semibold">Bales per month</span>
          <input
            type="number"
            min={1}
            value={balesPerMonth}
            onChange={(event) => setBalesPerMonth(event.target.value)}
            onBlur={() => setBalesPerMonth(String(Math.max(1, Number(balesPerMonth) || 1)))}
            className="mt-2 w-full rounded-lg bg-[#111] border border-[#1F2937] px-3 py-2 text-white"
          />
        </label>
      </div>
      <dl className="grid sm:grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-gray-500">Published bundle price</dt>
          <dd className="text-white font-semibold">{usd(result.unitCents)} {result.usePallet ? "at full-pallet quantity" : "under-pallet"}</dd>
        </div>
        <div>
          <dt className="text-gray-500">Estimated wire cost per bale</dt>
          <dd className="text-white font-semibold">{usd(Math.round(result.costPerBaleCents))} before freight</dd>
        </div>
        <div>
          <dt className="text-gray-500">Bundles needed this month</dt>
          <dd className="text-white font-semibold">{result.bundlesNeeded} (order minimum {MIN_BUNDLES_PER_SKU})</dd>
        </div>
        <div>
          <dt className="text-gray-500">Estimated monthly wire spend</dt>
          <dd className="text-white font-semibold">{usd(Math.round(result.monthlyCents))} before freight</dd>
        </div>
      </dl>
      <p className="text-xs text-gray-500">
        This estimate uses published bundle prices only. Freight, tax, and delivered totals are confirmed on the quote.
      </p>
      <Link href={quoteHref} className="btn-primary inline-flex">
        Send {selected.sku} to quote
      </Link>
    </div>
  );
}
