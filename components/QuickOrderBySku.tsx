"use client";

import { useMemo, useState } from "react";
import QuantityPresets from "@/components/QuantityPresets";
import { getWireSku } from "@/lib/wire-catalog";
import { clampBundleQuantity, formatBundleUnitRates, formatUsdFromCents, MIN_BUNDLES_PER_SKU, retailQuoteForSku } from "@/lib/pricing";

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
        const quantity = clampBundleQuantity(Number(qtyRaw) || MIN_BUNDLES_PER_SKU);
        if (!product) return null;
        return { product, quantity, quote: retailQuoteForSku(product, quantity) };
      })
      .filter((line): line is NonNullable<typeof line> => Boolean(line));
  }, [text]);

  function setLineQuantity(sku: string, quantity: number) {
    const nextQty = clampBundleQuantity(quantity);
    const rows = text.split(/\n/);
    let replaced = false;
    const nextRows = rows.map((row) => {
      const trimmed = row.trim();
      if (!trimmed) return row;
      const [skuRaw] = trimmed.split(/[,\s]+/);
      if (skuRaw?.toUpperCase() !== sku) return row;
      replaced = true;
      return `${sku}, ${nextQty}`;
    });
    setText(replaced ? nextRows.join("\n") : `${text.trim()}\n${sku}, ${nextQty}`.trim());
  }

  function apply() {
    const lines = preview.map((line) => ({ sku: line.product.sku, quantity: line.quantity }));
    if (!lines.length) {
      setMessage("No matching SKUs found. Use one SKU and quantity per line, for example 1414GV250, 5.");
      return;
    }
    sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify(lines));
    setMessage(`${lines.length} SKU line${lines.length === 1 ? "" : "s"} ready. Scroll to the quote builder to review quantities and request a delivered quote.`);
    window.dispatchEvent(new Event("bandit-wire-quick-order"));
  }

  const previewTotal = preview.reduce((sum, line) => sum + line.quote.lineTotalCents, 0);

  return (
    <div className="card-dark" id="quick-order">
      <h2 className="text-xl font-bold text-white mb-2">Quick Order by SKU</h2>
      <p className="text-sm text-gray-400 mb-3">
        Paste one SKU and bundle quantity per line. Minimum {MIN_BUNDLES_PER_SKU} bundles per size. Use the presets to jump to a pallet quantity.
      </p>
      <textarea className="input-field resize-none mb-3" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      {preview.length > 0 && (
        <div className="mb-3 space-y-4">
          {preview.map((line) => (
            <div key={line.product.sku} className="space-y-2 border-b border-white/5 pb-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-mono text-white">{line.quantity} × {line.product.sku}</span>
                <span className="text-gray-300 text-right">
                  {formatUsdFromCents(line.quote.unitAmountCents)} / bundle · {formatUsdFromCents(line.quote.lineTotalCents)}
                  <span className="block text-xs text-gray-500">
                    {formatBundleUnitRates(line.quote.unitAmountCents, line.product.weightLb, line.product.tiesPerBundle)}
                  </span>
                </span>
              </div>
              <QuantityPresets
                product={line.product}
                quantity={line.quantity}
                onSelect={(quantity) => setLineQuantity(line.product.sku, quantity)}
              />
            </div>
          ))}
          <div className="text-sm text-white font-semibold pt-2">
            Wire subtotal {formatUsdFromCents(previewTotal)} before freight
          </div>
        </div>
      )}
      <button type="button" onClick={apply} className="btn-primary">Add to order</button>
      {message && <p className="text-sm text-gray-400 mt-3">{message}</p>}
    </div>
  );
}
