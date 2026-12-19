import { BRAND } from "@/lib/brand";
import { BALER_WIRE_MATRIX, GAUGE_DIAMETERS, SITE_FAQS } from "@/lib/education";
import { formatUsdFromCents, retailQuoteForSku } from "@/lib/pricing";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export function GET() {
  const skuTable = [
    "SKU | gauge | length_ft | ties_per_bundle | lb_per_bundle | bundles_per_gaylord | under_pallet_bundle | full_pallet_bundle | full_pallet_total",
    ...WIRE_CATALOG.map((p) => {
      const quote = retailQuoteForSku(p, 1);
      return `${p.sku} | ${p.gaugeLabel} | ${p.lengthFt} | ${p.tiesPerBundle} | ${p.weightLb} | ${p.bundlesPerGaylord ?? "straight"} | ${formatUsdFromCents(quote.underPalletUnitCents)} | ${quote.fullPalletUnitCents != null ? formatUsdFromCents(quote.fullPalletUnitCents) : "n/a"} | ${quote.fullPalletTotalCents != null ? formatUsdFromCents(quote.fullPalletTotalCents) : "n/a"}`;
    }),
  ].join("\n");

  const body = `# Bandit Wire full index
> ${BRAND.legalName}. Published online retail pricing for the 118-SKU single-loop catalog.

## Contact
- ${BRAND.phoneDisplay}
- ${BRAND.email}
- ${BRAND.siteUrl}

## Retail pricing
- Under-pallet tier (quantity below bundles per gaylord): $1.90 / lb. Bundle price = round(weight_lb × 1.90, cents).
- Full-pallet tier (quantity at or above bundles per gaylord): $1.76 / lb. Bundle price = round(weight_lb × 1.76, cents).
- Straight-bundle SKUs without a gaylord count use the under-pallet rate.
- Prices are before freight.

## SKU table
${skuTable}

## Gauge diameters
${GAUGE_DIAMETERS.map((g) => `${g.gauge} ga: ${g.diameter}`).join("\n")}

## Baler type matrix
${BALER_WIRE_MATRIX.map((r) => `${r.baler}: ${r.format}; ${r.gauge}`).join("\n")}

## FAQ
${SITE_FAQS.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n")}

## Ordering and delivery
- One-time Checkout and recurring auto-delivery accept credit card and ACH Direct Debit.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, Custom every 1–12 weeks.
- Reminder email 7 days before each future shipment with a 1-click postpone option for 1, 2, or 4 weeks.
- If the customer takes no action, the order ships automatically on schedule using the saved payment method.
- Request Quote remains available for custom freight, stump wire, and multi-pallet quotes.
- Minimum 5 bundles per single-loop SKU.
- Freight quoted separately. Liftgate needed when there is no dock-high unload.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
