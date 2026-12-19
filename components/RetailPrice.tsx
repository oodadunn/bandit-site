import { formatUsdFromCents, retailQuoteForSku, RETAIL_RATE_COPY, type RetailQuote } from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";

export function RetailPriceStack({ product, quantity }: { product: WireSku; quantity?: number }) {
  const quote = retailQuoteForSku(product, quantity ?? 1);
  return (
    <div className="space-y-1">
      <div className="text-sm text-white font-semibold">{formatUsdFromCents(quote.underPalletUnitCents)} / bundle</div>
      <div className="text-xs text-gray-500">{RETAIL_RATE_COPY.underPallet}</div>
      {quote.fullPalletUnitCents != null && quote.fullPalletTotalCents != null && product.bundlesPerGaylord != null ? (
        <>
          <div className="text-sm text-[#39FF14] font-semibold">
            {formatUsdFromCents(quote.fullPalletUnitCents)} / bundle · {formatUsdFromCents(quote.fullPalletTotalCents)} / pallet
          </div>
          <div className="text-xs text-gray-500">
            {RETAIL_RATE_COPY.fullPallet} ({product.bundlesPerGaylord} bundles)
          </div>
        </>
      ) : (
        <div className="text-xs text-gray-500">Straight bundle · full-pallet gaylord tier not listed</div>
      )}
    </div>
  );
}

export function ActiveLinePrice({ quote }: { quote: RetailQuote }) {
  return (
    <div className="text-right">
      <div className="text-sm text-white font-semibold">{formatUsdFromCents(quote.unitAmountCents)} / bundle</div>
      <div className="text-xs text-gray-500">
        {quote.tier === "full_pallet" ? "Full-pallet tier" : "Under-pallet tier"} · {formatUsdFromCents(quote.lineTotalCents)}
      </div>
    </div>
  );
}
