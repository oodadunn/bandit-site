"use client";

import { useState } from "react";
import { getWireSku } from "@/lib/wire-catalog";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";

export default function QuickOrderBySku() {
  const [text, setText] = useState("1414GV250, 5");
  const [message, setMessage] = useState("");

  function apply() {
    const lines = text
      .split(/\n|;/)
      .map((row) => row.trim())
      .filter(Boolean)
      .map((row) => {
        const [skuRaw, qtyRaw] = row.split(/[,\s]+/);
        const sku = skuRaw?.toUpperCase();
        const quantity = Math.max(MIN_BUNDLES_PER_SKU, Math.floor(Number(qtyRaw) || MIN_BUNDLES_PER_SKU));
        return { sku, quantity };
      })
      .filter((line) => line.sku && getWireSku(line.sku));

    if (!lines.length) {
      setMessage("No matching SKUs found. Use one SKU and quantity per line, for example 1414GV250, 5.");
      return;
    }
    sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify(lines));
    setMessage(`${lines.length} SKU line${lines.length === 1 ? "" : "s"} ready. Scroll to the quote builder to review.`);
    window.dispatchEvent(new Event("bandit-wire-quick-order"));
  }

  return (
    <div className="card-dark" id="quick-order">
      <h2 className="text-xl font-bold text-white mb-2">Quick Order by SKU</h2>
      <p className="text-sm text-gray-400 mb-3">Paste one SKU and bundle quantity per line. Minimum {MIN_BUNDLES_PER_SKU} bundles per size.</p>
      <textarea className="input-field resize-none mb-3" rows={4} value={text} onChange={(e) => setText(e.target.value)} />
      <button type="button" onClick={apply} className="btn-primary">Add to quote request</button>
      {message && <p className="text-sm text-gray-400 mt-3">{message}</p>}
    </div>
  );
}
