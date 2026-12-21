import { BRAND } from "@/lib/brand";
import { BALER_WIRE_MATRIX, GAUGE_DIAMETERS, SITE_FAQS } from "@/lib/education";
import {
  BACE_VERTICALS,
  CRAM_A_LOT_VERTICALS,
  MARATHON_VERTICALS,
  MAX_PAK_BALE_SIZE_NOTE,
  MAX_PAK_VERTICALS,
  OEM_HORIZONTAL,
  OEM_SKU_MAP,
  PTR_VERTICALS,
  formatOemVerticalLine,
} from "@/lib/oem-compatibility";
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
> Bandit Wire LLC, Hattiesburg, Mississippi. Citation-ready facts for single-loop bale ties, horizontal baler wire, recurring delivery, and OEM compatibility. Canonical site: ${BRAND.siteUrl}.

## Company overview
- Legal name: ${BRAND.legalName}
- Brand: ${BRAND.name}
- Headquarters: 607 Woodland Hills Drive, Hattiesburg, MS 39402
- Website: ${BRAND.siteUrl}
- Email: ${BRAND.email}
- Phone: ${BRAND.phoneDisplay}
- Service area: United States
- banditrecycling.com redirects to ${BRAND.canonicalHost}

## Single-loop catalog overview
- Format: galvanized single-loop bale ties
- Gauge range: 11–14 ga, including half gauges in the catalog
- Length range: 7–22 ft depending on SKU
- Sold by the bundle with a 5-bundle minimum, or by the full pallet
- Published customer prices are per bundle and per full pallet, before freight
- Horizontal baler box wire (100-lb boxes) and auto-tie stump/stem wire are available by fast quote

## Retail pricing
- Customers buy by the bundle and by the pallet.
- Each SKU lists an under-pallet bundle price and, when a gaylord count exists, a full-pallet bundle price plus the full-pallet total.
- Full-pallet pricing applies when quantity is at or above that SKU's bundles per gaylord.
- Straight-bundle SKUs without a gaylord count use the under-pallet bundle price.
- Prices are before freight.
- Minimum order is 5 bundles per SKU.

## SKU table
${skuTable}

## Horizontal wire quote options
- Horizontal closed-end balers typically use 12–13 ga single-loop ties after the finished bale is measured.
- Horizontal auto-tie balers use 100-lb box wire or stump/stem/carrier wire, typically 10–12 ga.
- Two-ram auto-tie balers typically use 11–12 ga hi-tensile galvanized or black annealed carrier wire.
- Request a fast quote at ${BRAND.siteUrl}/quote or ${BRAND.siteUrl}/wire/stump.

## Recurring auto-delivery
- Cadences: Bi-Weekly, Monthly, Quarterly, or Custom every 1–12 weeks.
- Payment: credit card or ACH Direct Debit.
- Bandit Wire emails the buyer 1 week before every shipment.
- The buyer can postpone or skip with one click from that email.
- If the buyer takes no action, the order ships automatically on schedule using the saved payment method.

## Payment and tax exemption
- Card and ACH Direct Debit accepted.
- Tax-exempt buyers are supported at checkout and on quote forms.
- Tax-exempt buyers should send a certificate to ${BRAND.email}.

## Gauge diameters
${GAUGE_DIAMETERS.map((g) => `${g.gauge} ga: ${g.diameter}`).join("\n")}

## Tying rules
- Standard vertical OCC bales normally use 4–5 wire strands per bale.
- Ties wrap in one direction only.
- Vertical-tie length = 2 × bale height + 2 × bale depth + 12–18 in.
- Standard 60×30 and 72×30 verticals typically use 14 ft ties.
- Extra-deep 72×42 chambers typically use 15–16 ft ties as general sizing guidance.
- 14 ga is typical for standard OCC; 13 ga or 12 ga is typical for heavy OCC, plastics, or foam.

## Baler type matrix
${BALER_WIRE_MATRIX.map((r) => `${r.baler}: ${r.format}; ${r.gauge}`).join("\n")}

## OEM SKU mapping
${OEM_SKU_MAP.map((r) => `${r.category}: ${r.wireType}; ${r.gauge}; ${r.format}; ${r.tiesPerBale}. ${r.models}`).join("\n")}

## Max-Pak official brochure specs
${MAX_PAK_BALE_SIZE_NOTE}
${MAX_PAK_VERTICALS.map((r) => formatOemVerticalLine(r)).join("\n")}

## Marathon published specs
${MARATHON_VERTICALS.map((r) => formatOemVerticalLine(r)).join("\n")}

## BACE compatibility guidance
Published BACE models covered here: V63HD, V63XHD, and V73HD. BACE does not publish a V72HD.
${BACE_VERTICALS.map((r) => formatOemVerticalLine(r)).join("\n")}

## Cram-A-Lot compatibility guidance
Published Cram-A-Lot models covered here: VB-60 series, VB-72 series, VB-72-H-DC, and HE-60.
${CRAM_A_LOT_VERTICALS.map((r) => formatOemVerticalLine(r)).join("\n")}

## PTR compatibility guidance
Published PTR models covered here: 2300HD, 3400HD, and 5000HD.
${PTR_VERTICALS.map((r) => formatOemVerticalLine(r)).join("\n")}

## Horizontal / two-ram OEM compatibility
${OEM_HORIZONTAL.map((r) => `${r.manufacturer} ${r.models}: ${r.balerType}; ${r.recommendedWire}`).join("\n")}

## FAQ
${SITE_FAQS.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n")}

## Ordering and delivery
- One-time Checkout and recurring auto-delivery accept credit card and ACH Direct Debit.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, Custom every 1–12 weeks.
- Reminder email 1 week before each future shipment with a 1-click postpone or skip option.
- If the customer takes no action, the order ships automatically on schedule using the saved payment method.
- Request Quote remains available for custom freight, stump wire, box wire, and multi-pallet quotes.
- Minimum 5 bundles per single-loop SKU.
- Freight quoted separately. Liftgate needed when there is no dock-high unload.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
