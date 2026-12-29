"use client";

import { useMemo, useState } from "react";
import QuantityPresets from "@/components/QuantityPresets";
import { getWireSku } from "@/lib/wire-catalog";
import HorizontalQuantityPresets from "@/components/HorizontalQuantityPresets";
import { clampBundleQuantity, formatBundleUnitRates, formatUsdFromCents, MIN_BUNDLES_PER_SKU, retailQuoteForSku } from "@/lib/pricing";
import { horizontalRetailQuote } from "@/lib/horizontal-retail";
import { clampQuoteQuantity, getQuoteProduct } from "@/lib/quote-products";

export default function QuickOrderBySku() {
  const [text, setText] = useState("BW-SL-14GV-14F-250, 5");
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
        if (product) {
          const quantity = clampBundleQuantity(Number(qtyRaw) || MIN_BUNDLES_PER_SKU);
          return {
            sku: product.sku,
            quantity,
            label: `${quantity} × ${product.sku}`,
            detail: `${formatUsdFromCents(retailQuoteForSku(product, quantity).unitAmountCents)} / bundle · ${formatUsdFromCents(retailQuoteForSku(product, quantity).lineTotalCents)}`,
            unitRates: formatBundleUnitRates(
              retailQuoteForSku(product, quantity).unitAmountCents,
              product.weightLb,
              product.tiesPerBundle
            ),
            lineTotalCents: retailQuoteForSku(product, quantity).lineTotalCents,
            wireSku: product,
          };
        }
        const quoteProduct = sku ? getQuoteProduct(sku) : null;
        if (!quoteProduct || quoteProduct.kind === "single-loop") return null;
        const quantity = clampQuoteQuantity(quoteProduct.kind, Number(qtyRaw) || 1);
        const horizontal = horizontalRetailQuote(quoteProduct.id, quantity);
        return {
          sku: quoteProduct.id,
          quantity,
          label: `${quantity} × ${quoteProduct.id}`,
          detail:
            horizontal?.lineTotalCents != null
              ? `${formatUsdFromCents(horizontal.unitAmountCents ?? 0)} / ${horizontal.unitLabel.replace(/s$/, "")} · ${formatUsdFromCents(horizontal.lineTotalCents)}`
              : "Quote on request",
          unitRates: horizontal?.tierLabel ?? quoteProduct.packageLabel,
          lineTotalCents: horizontal?.lineTotalCents ?? 0,
          wireSku: null,
        };
      })
      .filter((line): line is NonNullable<typeof line> => Boolean(line));
  }, [text]);

  function setLineQuantity(sku: string, quantity: number) {
    const product = getQuoteProduct(sku);
    const nextQty = product?.kind === "single-loop" || !product
      ? clampBundleQuantity(quantity)
      : clampQuoteQuantity(product.kind, quantity);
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
    const lines = preview.map((line) => ({ sku: line.sku, quantity: line.quantity }));
    if (!lines.length) {
      setMessage("No matching SKUs found. Use one SKU and quantity per line, for example BW-SL-14GV-14F-250, 5 or BW-BX-11BA-100, 1.");
      return;
    }
    sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify(lines));
    setMessage(`${lines.length} SKU line${lines.length === 1 ? "" : "s"} ready. Scroll to the quote builder to review quantities and request a delivered quote.`);
    window.dispatchEvent(new Event("bandit-wire-quick-order"));
  }

  const previewTotal = preview.reduce((sum, line) => sum + line.lineTotalCents, 0);

  return (
    <div className="card-dark" id="quick-order">
      <h2 className="text-xl font-bold text-white mb-2">Quick Order by SKU</h2>
      <p className="text-sm text-gray-400 mb-3">
        Paste one SKU and quantity per line. Single-loop ties use a {MIN_BUNDLES_PER_SKU}-bundle minimum. Box wire is ordered by carton or full skid. Stem wire is ordered by spool count.
      </p>
      <textarea className="input-field resize-none mb-3" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      {preview.length > 0 && (
        <div className="mb-3 space-y-4">
          {preview.map((line) => (
            <div key={line.sku} className="space-y-2 border-b border-white/5 pb-3">
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="font-mono text-white">{line.label}</span>
                <span className="text-gray-300 text-right">
                  {line.detail}
                  <span className="block text-xs text-gray-500">{line.unitRates}</span>
                </span>
              </div>
              {line.wireSku ? (
                <QuantityPresets
                  product={line.wireSku}
                  quantity={line.quantity}
                  onSelect={(quantity) => setLineQuantity(line.sku, quantity)}
                />
              ) : (
                <HorizontalQuantityPresets
                  sku={line.sku}
                  quantity={line.quantity}
                  onSelect={(quantity) => setLineQuantity(line.sku, quantity)}
                />
              )}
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
