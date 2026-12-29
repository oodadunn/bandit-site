import { formatUsdFromCents } from "@/lib/pricing";
import { horizontalRetailQuote } from "@/lib/horizontal-retail";

export default function HorizontalRetailPrice({
  sku,
  quantity = 1,
  compact = false,
}: {
  sku: string;
  quantity?: number;
  compact?: boolean;
}) {
  const quote = horizontalRetailQuote(sku, quantity);
  if (!quote) return null;
  if (quote.quoteOnRequest || quote.lineTotalCents == null || quote.unitAmountCents == null) {
    return (
      <div className={compact ? "text-xs text-gray-400" : "text-sm text-[var(--text-secondary)]"}>
        Quote on request
      </div>
    );
  }

  return (
    <div className={compact ? "space-y-1" : "space-y-1.5"}>
      <div className={compact ? "text-sm font-semibold text-white" : "text-lg font-bold text-[var(--text-primary)]"}>
        {formatUsdFromCents(quote.unitAmountCents)} / {quote.unitLabel === "cartons" || quote.unitLabel === "spools" ? quote.unitLabel.replace(/s$/, "") : quote.unitLabel}
      </div>
      <div className="text-xs text-[var(--text-tertiary)]">{quote.tierLabel}</div>
      {quantity > 1 && (
        <div className="text-xs text-[var(--text-secondary)]">
          {quantity} {quote.unitLabel} · {formatUsdFromCents(quote.lineTotalCents)}
          {quote.delivered ? " delivered" : " before freight"}
        </div>
      )}
      {!compact && <p className="text-xs text-[var(--text-tertiary)]">{quote.freightNote}</p>}
    </div>
  );
}
