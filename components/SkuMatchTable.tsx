import Link from "next/link";
import type { WireSku } from "@/lib/wire-catalog";

export default function SkuMatchTable({
  products,
  caption,
}: {
  products: WireSku[];
  caption: string;
}) {
  if (products.length === 0) {
    return <p>No catalog SKUs match this filter. Request a quote with the baler make and model.</p>;
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-[#111] text-left text-gray-400">
            <th scope="col" className="px-4 py-3">SKU</th>
            <th scope="col" className="px-4 py-3">Gauge</th>
            <th scope="col" className="px-4 py-3">Length</th>
            <th scope="col" className="px-4 py-3">Ties / bundle</th>
            <th scope="col" className="px-4 py-3">Bundle weight</th>
            <th scope="col" className="px-4 py-3">Gaylord</th>
          </tr>
        </thead>
        <tbody>
          {products.map((product) => (
            <tr key={product.sku} className="border-t border-white/5">
              <th scope="row" className="px-4 py-3 text-white">
                <Link href={`/wire/products/${product.sku}`} className="text-[var(--green-accent)] underline">
                  {product.sku}
                </Link>
              </th>
              <td className="px-4 py-3">{product.gaugeLabel} ga</td>
              <td className="px-4 py-3">{product.lengthLabel}</td>
              <td className="px-4 py-3">{product.tiesPerBundle}</td>
              <td className="px-4 py-3">{product.weightLb} lb</td>
              <td className="px-4 py-3">{product.bundlesPerGaylord ?? "Straight bundle"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
