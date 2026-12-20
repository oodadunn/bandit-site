"use client";

import { useState } from "react";
import QuantityPresets from "@/components/QuantityPresets";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";

export default function SkuOrderPresets({ product }: { product: WireSku }) {
  const [quantity, setQuantity] = useState(MIN_BUNDLES_PER_SKU);

  function addPreset(nextQuantity: number) {
    setQuantity(nextQuantity);
    try {
      const raw = sessionStorage.getItem("bandit-wire-quick-order");
      const existing = raw ? (JSON.parse(raw) as { sku: string; quantity: number }[]) : [];
      const next = Array.isArray(existing) ? existing.filter((line) => line.sku !== product.sku) : [];
      next.push({ sku: product.sku, quantity: nextQuantity });
      sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify(next));
    } catch {
      sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify([{ sku: product.sku, quantity: nextQuantity }]));
    }
    window.dispatchEvent(new Event("bandit-wire-quick-order"));
    document.getElementById("order-builder")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return <QuantityPresets product={product} quantity={quantity} onSelect={addPreset} />;
}
