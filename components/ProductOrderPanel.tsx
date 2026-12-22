"use client";

import { useState } from "react";
import Link from "next/link";
import QuantityPresets from "@/components/QuantityPresets";
import { RetailPriceStack } from "@/components/RetailPrice";
import {
  clampBundleQuantity,
  formatUsdFromCents,
  FREIGHT_CHECKOUT_NOTE,
  MIN_BUNDLES_PER_SKU,
  retailQuoteForSku,
} from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";
import { isDirectCheckoutEnabled, QUOTE_CTA_LABEL } from "@/lib/direct-checkout";

export default function ProductOrderPanel({ product }: { product: WireSku }) {
  const [quantity, setQuantity] = useState(MIN_BUNDLES_PER_SKU);
  const quote = retailQuoteForSku(product, quantity);

  return (
    <div className="space-y-4">
      <div className="card-dark">
        <p className="text-xs text-gray-500 uppercase tracking-wider mb-2">Published retail price</p>
        <RetailPriceStack product={product} quantity={quantity} showUnitPrices />
        <p className="text-xs text-gray-500 mt-3">
          {formatUsdFromCents(quote.unitAmountCents)}/bundle at this quantity · {formatUsdFromCents(quote.lineTotalCents)} for {quantity} bundles
        </p>
      </div>
      <div>
        <label className="input-label">Bundle quantity</label>
        <input
          className="input-field mb-3"
          type="number"
          min={MIN_BUNDLES_PER_SKU}
          value={quantity}
          onChange={(e) => setQuantity(clampBundleQuantity(Number(e.target.value)))}
        />
        <QuantityPresets product={product} quantity={quantity} onSelect={setQuantity} />
      </div>
      <p className="text-sm text-gray-400">{FREIGHT_CHECKOUT_NOTE}</p>
      <div className="flex flex-wrap gap-3">
        <Link
          href={`/wire/order?sku=${product.sku}&qty=${quantity}`}
          className="btn-primary"
          onClick={() => {
            sessionStorage.setItem("bandit-wire-quick-order", JSON.stringify([{ sku: product.sku, quantity }]));
          }}
        >
          {isDirectCheckoutEnabled() ? "Order this SKU" : QUOTE_CTA_LABEL}
        </Link>
        <Link href="/wire/order" className="btn-secondary">Back to catalog</Link>
      </div>
    </div>
  );
}
