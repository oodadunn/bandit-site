import { BRAND } from "@/lib/brand";
import { BALER_WIRE_MATRIX, GAUGE_DIAMETERS, SITE_FAQS } from "@/lib/education";
import { MAX_PAK_BALE_SIZE_NOTE, OEM_48X30, OEM_60X30, OEM_72X30, OEM_HORIZONTAL, OEM_SKU_MAP, formatOemVerticalLine } from "@/lib/oem-compatibility";
import { formatUsdFromCents, retailQuoteForSku } from "@/lib/pricing";
import { WIRE_CATALOG } from "@/lib/wire-catalog";
import { ensurePublishedRetailRates } from "@/lib/published-retail";

export const dynamic = "force-dynamic";

export async function GET() {
  await ensurePublishedRetailRates();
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
- Customers buy by the bundle and by the pallet.
- Each SKU lists an under-pallet bundle price and, when a gaylord count exists, a full-pallet bundle price plus the full-pallet total.
- Full-pallet pricing applies when quantity is at or above that SKU's bundles per gaylord.
- Straight-bundle SKUs without a gaylord count use the under-pallet bundle price.
- Prices are before freight.
- Minimum order is 5 bundles per SKU.

## SKU table
${skuTable}

## Gauge diameters
${GAUGE_DIAMETERS.map((g) => `${g.gauge} ga: ${g.diameter}`).join("\n")}

## Baler type matrix
${BALER_WIRE_MATRIX.map((r) => `${r.baler}: ${r.format}; ${r.gauge}`).join("\n")}

## OEM SKU mapping
${OEM_SKU_MAP.map((r) => `${r.category}: ${r.wireType}; ${r.gauge}; ${r.format}; ${r.tiesPerBale}. ${r.models}`).join("\n")}

## Max-Pak bale-size note
${MAX_PAK_BALE_SIZE_NOTE}

## 48x30 OEM compatibility
${OEM_48X30.map((r) => formatOemVerticalLine(r)).join("\n")}

## 60x30 OEM compatibility
${OEM_60X30.map((r) => formatOemVerticalLine(r)).join("\n")}

## 72x30 OEM compatibility
${OEM_72X30.map((r) => formatOemVerticalLine(r)).join("\n")}

## Horizontal / two-ram OEM compatibility
${OEM_HORIZONTAL.map((r) => `${r.manufacturer} ${r.models}: ${r.balerType}; ${r.recommendedWire}`).join("\n")}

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
