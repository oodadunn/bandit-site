"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ALL_COUNTS, ALL_GAUGES, ALL_LENGTHS, PRIMARY_GAUGES, filterWireCatalog, type WireSku } from "@/lib/wire-catalog";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";
import { RetailPriceStack } from "@/components/RetailPrice";
import SkuOrderPresets from "@/components/SkuOrderPresets";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

type Props = {
  initialGauge?: number | null;
  initialLength?: number | null;
  initialCount?: number | null;
  skus?: WireSku[];
  showFilters?: boolean;
};

export default function WireCatalog({
  initialGauge = null,
  initialLength = null,
  initialCount = null,
  skus,
  showFilters = true,
}: Props) {
  const [gauge, setGauge] = useState<number | null>(initialGauge);
  const [lengthFt, setLengthFt] = useState<number | null>(initialLength);
  const [count, setCount] = useState<number | null>(initialCount);
  const [query, setQuery] = useState("");

  const rows = useMemo(() => {
    const source = skus ?? filterWireCatalog({ gauge, lengthFt, tiesPerBundle: count, query });
    if (!skus) return source;
    return source.filter((p) => {
      if (gauge != null && p.gauge !== gauge) return false;
      if (lengthFt != null && p.lengthFt !== lengthFt) return false;
      if (count != null && p.tiesPerBundle !== count) return false;
      if (query && !`${p.sku} ${p.name}`.toLowerCase().includes(query.toLowerCase())) return false;
      return true;
    });
  }, [skus, gauge, lengthFt, count, query]);

  return (
    <div>
      {showFilters && (
        <div className="card-dark mb-6 space-y-4">
          <div>
            <label className="input-label">Search SKU, gauge, or length</label>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="BW-SL-14GV-14F-250, 14 ga, 14 ft..."
              className="input-field"
            />
          </div>
          <FilterRow
            label="Gauge"
            options={ALL_GAUGES.map((g) => ({ value: g, label: `${g} ga` }))}
            value={gauge}
            onChange={setGauge}
            highlight={PRIMARY_GAUGES as unknown as number[]}
          />
          <FilterRow
            label="Length"
            options={ALL_LENGTHS.map((n) => ({ value: n, label: n === 21.5 ? "21.5 ft" : `${n} ft` }))}
            value={lengthFt}
            onChange={setLengthFt}
          />
          <FilterRow
            label="Ties per bundle"
            options={ALL_COUNTS.map((n) => ({ value: n, label: String(n) }))}
            value={count}
            onChange={setCount}
          />
          <p className="text-xs text-gray-500">
            {rows.length} matching SKU{rows.length === 1 ? "" : "s"} · {MIN_BUNDLES_PER_SKU}-bundle minimum per size · prices shown per bundle and per full pallet
          </p>
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-[#111] border-b border-[#1F2937] text-left text-gray-400">
              <th className="px-4 py-3 font-semibold">SKU</th>
              <th className="px-4 py-3 font-semibold">Gauge</th>
              <th className="px-4 py-3 font-semibold">Length</th>
              <th className="px-4 py-3 font-semibold">Ties / bundle</th>
              <th className="px-4 py-3 font-semibold">Weight</th>
              <th className="px-4 py-3 font-semibold">Gaylord / pallet</th>
              <th className="px-4 py-3 font-semibold">Retail price</th>
              <th className="px-4 py-3 font-semibold">Quick quantity</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p, i) => (
              <tr key={p.sku} className={`border-b border-white/5 ${i % 2 === 0 ? "bg-[#0A0A0A]" : "bg-[#0d0d0d]"}`}>
                <td className="px-4 py-3">
                  <Link href={`/wire/products/${p.sku}`} className="text-[#39FF14] font-mono hover:underline">
                    {p.sku}
                  </Link>
                </td>
                <td className="px-4 py-3 text-white">{p.gaugeLabel} ga</td>
                <td className="px-4 py-3 text-white">{p.lengthLabel}</td>
                <td className="px-4 py-3 text-gray-300">{p.tiesPerBundle}</td>
                <td className="px-4 py-3 text-gray-300">{p.weightLb} lb</td>
                <td className="px-4 py-3 text-gray-300">{p.packaging}</td>
                <td className="px-4 py-3">
                  <RetailPriceStack product={p} showUnitPrices />
                </td>
                <td className="px-4 py-3 min-w-[220px]">
                  <SkuOrderPresets product={p} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function FilterRow({
  label,
  options,
  value,
  onChange,
  highlight = [],
}: {
  label: string;
  options: { value: number; label: string }[];
  value: number | null;
  onChange: (v: number | null) => void;
  highlight?: number[];
}) {
  return (
    <div>
      <div className="input-label">{label}</div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => onChange(null)}
          className={`selector-chip text-xs ${value == null ? "border-[#39FF14] text-[#39FF14]" : "border-[#1F2937] text-gray-400"}`}
        >
          All
        </button>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`selector-chip text-xs ${
              value === opt.value
                ? "border-[#39FF14] text-[#39FF14] bg-[#39FF14]/10"
                : highlight.includes(opt.value)
                  ? "border-[#39FF14]/40 text-gray-300"
                  : "border-[#1F2937] text-gray-400"
            }`}
          >
            {label === "Gauge" ? <WireGaugeIndicator gauge={opt.value} /> : opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
