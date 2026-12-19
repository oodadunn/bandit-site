"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ALL_LENGTHS, WIRE_CATALOG } from "@/lib/wire-catalog";

export default function TieLengthCalculator() {
  const [direction, setDirection] = useState<"vertical" | "horizontal">("vertical");
  const [first, setFirst] = useState(48);
  const [second, setSecond] = useState(30);
  const [allowance, setAllowance] = useState(12);

  const result = useMemo(() => {
    const inches = 2 * first + 2 * second + allowance;
    const feet = inches / 12;
    const catalog = ALL_LENGTHS.find((len) => len >= feet - 0.001) ?? ALL_LENGTHS[ALL_LENGTHS.length - 1];
    const matches = WIRE_CATALOG.filter((p) => p.lengthFt === catalog).slice(0, 8);
    return { inches, feet, catalog, matches };
  }, [first, second, allowance]);

  return (
    <div className="card-dark" id="tie-length-calculator">
      <h2 className="text-xl font-bold text-white mb-2">Tie Length Calculator</h2>
      <p className="text-sm text-gray-400 mb-4">
        Vertical-tie length = 2 × bale height + 2 × bale depth + 12–18 in. Confirm with your baler manual or current bundle label.
      </p>
      <div className="grid sm:grid-cols-2 gap-4 mb-4">
        <div>
          <label className="input-label">Tie direction</label>
          <select className="input-field" value={direction} onChange={(e) => setDirection(e.target.value as "vertical" | "horizontal")}>
            <option value="vertical">Vertical-tie baler</option>
            <option value="horizontal">Horizontal-tie baler</option>
          </select>
        </div>
        <div>
          <label className="input-label">Allowance (in)</label>
          <input className="input-field" type="number" min={12} max={18} value={allowance} onChange={(e) => setAllowance(Number(e.target.value))} />
        </div>
        <div>
          <label className="input-label">{direction === "vertical" ? "Bale height (in)" : "Bale length (in)"}</label>
          <input className="input-field" type="number" min={1} value={first} onChange={(e) => setFirst(Number(e.target.value))} />
        </div>
        <div>
          <label className="input-label">{direction === "vertical" ? "Bale depth (in)" : "Bale width (in)"}</label>
          <input className="input-field" type="number" min={1} value={second} onChange={(e) => setSecond(Number(e.target.value))} />
        </div>
      </div>
      <p className="text-white font-semibold mb-2">
        Computed length: {result.inches.toFixed(1)} in ({result.feet.toFixed(2)} ft). Next catalog length: {result.catalog} ft.
      </p>
      <p className="text-xs text-gray-500 mb-4">Confirm with your baler manual or current bundle label.</p>
      <div className="flex flex-wrap gap-2">
        {result.matches.map((p) => (
          <Link key={p.sku} href={`/wire/products/${p.sku}`} className="text-xs font-mono text-[#39FF14] border border-[#39FF14]/30 rounded-full px-3 py-1">
            {p.sku}
          </Link>
        ))}
      </div>
    </div>
  );
}
