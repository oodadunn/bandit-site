"use client";

import { useMemo, useState } from "react";
import { getWireSku } from "@/lib/wire-catalog";
import { formatUsdFromCents, MIN_BUNDLES_PER_SKU, retailQuoteForSku } from "@/lib/pricing";

export default function QuickOrderBySku() {
  const [text, setText] = useState("1414GV250, 5");
  const [message, setMessage] = useState("");

  const preview = useMemo(() => {
    return text
      .split(/\n|;/)
      .map((row) => row.trim())
      .filter(Boolean)
      .map((row) => {
        const [skuRaw, qtyRaw] = row.split(/[,\s]+/);
        const sku = skuRaw?.toUpperCase();
        const product = sku ? getWireSku(sku) : undefined;
        const quantity = Math.max(MIN_BUNDLES_PER_SKU, Math.floor(Number(qtyRaw) || MIN_BUNDLES_PER_SKU));
        if (!product) return null;
        return { product, quantity, quote: retailQuoteForSku(product, quantity) };
      })
      .filter((line): line is NonNullable<typeof line> => Boolean(line));
  }, [text]);

  function apply() {
    const lines = preview.map((line) => ({ sku: line.product.sku, quantity: line.quantity }));
    if (!lines.length) {
      setMessage("No matching SKUs found. Use one SKU and quantity per line, for example 1414GV250, 5.");
      return;
    }
    sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify(lines));
    setMessage(`${lines.length} SKU line${lines.length === 1 ? "" : "s"} ready. Scroll to checkout or the quote builder to review.`);
    window.dispatchEvent(new Event("bandit-wire-quick-order"));
  }

  const previewTotal = preview.reduce((sum, line) => sum + line.quote.lineTotalCents, 0);

  return (
    <div className="card-dark" id="quick-order">
      <h2 className="text-xl font-bold text-white mb-2">Quick Order by SKU</h2>
      <p className="text-sm text-gray-400 mb-3">
        Paste one SKU and bundle quantity per line. Minimum {MIN_BUNDLES_PER_SKU} bundles per size. Prices switch to the full-pallet rate when quantity reaches a gaylord.
      </p>
      <textarea className="input-field resize-none mb-3" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      {preview.length > 0 && (
        <div className="mb-3 space-y-2">
          {preview.map((line) => (
            <div key={line.product.sku} className="flex items-center justify-between gap-3 text-sm">
              <span className="font-mono text-white">{line.quantity} × {line.product.sku}</span>
              <span className="text-gray-300">
                {formatUsdFromCents(line.quote.unitAmountCents)} / bundle · {line.quote.tier === "full_pallet" ? "full pallet" : "under pallet"} · {formatUsdFromCents(line.quote.lineTotalCents)}
              </span>
            </div>
          ))}
          <div className="text-sm text-white font-semibold pt-2 border-t border-white/10">
            Wire subtotal {formatUsdFromCents(previewTotal)} before freight
          </div>
        </div>
      )}
      <button type="button" onClick={apply} className="btn-primary">Add to order</button>
      {message && <p className="text-sm text-gray-400 mt-3">{message}</p>}
    </div>
  );
}
