import {
  formatBundleUnitRates,
  formatUsdFromCents,
  retailQuoteForSku,
  type RetailQuote,
} from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";

export function RetailPriceStack({
  product,
  quantity,
  showUnitPrices = false,
}: {
  product: WireSku;
  quantity?: number;
  showUnitPrices?: boolean;
}) {
  const quote = retailQuoteForSku(product, quantity ?? 1);
  const underRates = showUnitPrices
    ? formatBundleUnitRates(quote.underPalletUnitCents, product.weightLb, product.tiesPerBundle)
    : "";
  const palletRates =
    showUnitPrices && quote.fullPalletUnitCents != null
      ? formatBundleUnitRates(quote.fullPalletUnitCents, product.weightLb, product.tiesPerBundle)
      : "";
  return (
    <div className="space-y-1">
      <div className="text-sm text-white font-semibold">{formatUsdFromCents(quote.underPalletUnitCents)} / bundle</div>
      {underRates ? <div className="text-xs text-[var(--text-secondary)]">{underRates}</div> : null}
      {quote.fullPalletUnitCents != null && quote.fullPalletTotalCents != null && product.bundlesPerGaylord != null ? (
        <div className="text-sm text-[#39FF14] font-semibold break-words">
          {formatUsdFromCents(quote.fullPalletUnitCents)}/bundle
          {palletRates ? ` · ${palletRates}` : ""}
          {` · ${formatUsdFromCents(quote.fullPalletTotalCents)} full pallet`}
        </div>
      ) : (
        <div className="text-xs text-gray-500">Straight bundle</div>
      )}
    </div>
  );
}

export function ActiveLinePrice({
  quote,
  tiesPerBundle,
  showUnitPrices = false,
}: {
  quote: RetailQuote;
  tiesPerBundle?: number | null;
  showUnitPrices?: boolean;
}) {
  const unitRates = showUnitPrices
    ? formatBundleUnitRates(quote.unitAmountCents, quote.weightLb, tiesPerBundle)
    : "";
  return (
    <div className="text-right">
      <div className="text-sm text-white font-semibold">{formatUsdFromCents(quote.unitAmountCents)} / bundle</div>
      {unitRates ? <div className="text-xs text-[var(--text-secondary)]">{unitRates}</div> : null}
      <div className="text-xs text-gray-500">
        {quote.tier === "full_pallet" ? "Full-pallet price" : "Bundle price"} · {formatUsdFromCents(quote.lineTotalCents)}
      </div>
    </div>
  );
}
