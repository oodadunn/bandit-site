import Link from "next/link";
import { ALL_GAUGES, WIRE_CATALOG } from "@/lib/wire-catalog";
import { RetailPriceStack } from "@/components/RetailPrice";
import SkuOrderPresets from "@/components/SkuOrderPresets";

export default function SkuSpecTables() {
  return (
    <div className="space-y-10">
      {ALL_GAUGES.map((gauge) => {
        const rows = WIRE_CATALOG.filter((p) => p.gauge === gauge);
        return (
          <section key={gauge} id={`gauge-${gauge}`}>
            <h2 className="text-2xl font-black text-white mb-2">{gauge} ga galvanized single-loop ties</h2>
            <p className="text-sm text-gray-400 mb-3">
              Scan every {gauge} ga SKU by length, ties per bundle, bundle weight, gaylord quantity, and published retail price.
            </p>
            <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
              <table className="w-full text-sm">
                <caption className="sr-only">{gauge} gauge galvanized single-loop bale ties</caption>
                <thead>
                  <tr className="bg-[#111] text-left text-gray-400">
                    <th scope="col" className="px-4 py-3">SKU</th>
                    <th scope="col" className="px-4 py-3">Gauge</th>
                    <th scope="col" className="px-4 py-3">Length (ft)</th>
                    <th scope="col" className="px-4 py-3">Ties / bundle</th>
                    <th scope="col" className="px-4 py-3">Weight / bundle (lb)</th>
                    <th scope="col" className="px-4 py-3">Bundles / gaylord</th>
                    <th scope="col" className="px-4 py-3">Retail price</th>
                    <th scope="col" className="px-4 py-3">Quick quantity</th>
                    <th scope="col" className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.sku} className="border-t border-white/5">
                      <th scope="row" className="px-4 py-3 font-mono text-[#39FF14]">
                        <Link href={`/wire/products/${p.sku}`}>{p.sku}</Link>
                      </th>
                      <td className="px-4 py-3 text-white">{p.gaugeLabel}</td>
                      <td className="px-4 py-3 text-white">{p.lengthFt}</td>
                      <td className="px-4 py-3 text-gray-300">{p.tiesPerBundle}</td>
                      <td className="px-4 py-3 text-gray-300">{p.weightLb}</td>
                      <td className="px-4 py-3 text-gray-300">{p.bundlesPerGaylord ?? "Straight bundle"}</td>
                      <td className="px-4 py-3">
                        <RetailPriceStack product={p} showUnitPrices />
                      </td>
                      <td className="px-4 py-3 min-w-[220px]">
                        <SkuOrderPresets product={p} />
                      </td>
                      <td className="px-4 py-3">
                        <Link href={`/wire/order?sku=${p.sku}`} className="text-xs text-[#39FF14] hover:underline">Quote</Link>
                        {" · "}
                        <Link href={`/reorder`} className="text-xs text-gray-400 hover:text-white">Reorder</Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
