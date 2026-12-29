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
import { SEO_PAGES } from "@/lib/seo-pages";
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
> Bandit Wire LLC. Ships Nationwide from Regional Warehouses. Citation-ready facts for single-loop bale ties, horizontal baler wire, recurring delivery, and OEM compatibility. Canonical site: ${BRAND.siteUrl}.

## Company overview
- Legal name: ${BRAND.legalName}
- Brand: ${BRAND.name}
- Fulfillment: Ships Nationwide from Regional Warehouses
- Website: ${BRAND.siteUrl}
- Email: ${BRAND.email}
- Phone: ${BRAND.phoneDisplay}
- Service area: United States
- banditrecycling.com redirects to ${BRAND.canonicalHost}

## Single-loop catalog overview
- Format: galvanized single-loop bale ties
- Gauge range: 11–15 ga, including half gauges 12.5, 13.5, and 14.5
- Length range: 7–22 ft depending on SKU
- Sold by the bundle with a 5-bundle minimum, or by the full pallet
- Published customer prices are per bundle and per full pallet, before freight
- Customers request a fast freight-included quote online, or by email or phone, before payment
- Horizontal baler box wire is ordered by 50 lb or 100 lb carton or full skid. Black annealed stand / stump / stem wire is ordered by spool count. Galvanized high-tensile spools are quote on request

## Retail pricing
- Customers buy by the bundle and by the pallet.
- Each SKU lists an under-pallet bundle price and, when a gaylord count exists, a full-pallet bundle price plus the full-pallet total.
- Full-pallet pricing applies when quantity is at or above that SKU's bundles per gaylord.
- Straight-bundle SKUs without a gaylord count use the under-pallet bundle price.
- Prices are before freight.
- Minimum order is 5 bundles per SKU.
- After the wire subtotal is shown, customers request a freight-included delivered quote before payment.

## SKU table
${skuTable}

## Horizontal wire quote options
- Horizontal closed-end balers typically use 12–13 ga single-loop ties after the finished bale is measured.
- Horizontal auto-tie balers use 50 lb or 100 lb box wire cartons or stump/stem/carrier spools, typically 10–12 ga.
- Two-ram auto-tie balers use stand / carrier / stump wire, not 100 lb box wire: 11–12 ga hi-tensile galvanized or 10–11 ga black annealed, about 1,800 lb.
- Request a fast freight-included quote at ${BRAND.siteUrl}/quote or ${BRAND.siteUrl}/wire/order. Stump and box wire quotes also start at ${BRAND.siteUrl}/quote.

## Recurring auto-delivery
- Cadences: Bi-Weekly, Monthly, Quarterly, or Custom every 1–12 weeks.
- Recurring delivery starts from a freight-included quote. Payment is collected after the delivered total is confirmed.
- Bandit Wire emails the buyer 1 week before every shipment.
- The buyer can postpone or skip with one click from that email.
- If the buyer takes no action, the order ships automatically on the confirmed schedule.

## Payment and tax exemption
- Online checkout is paused while delivered LTL freight pricing is finalized.
- Customers request a fast freight-included quote online at ${BRAND.siteUrl}/wire/order, or by email or phone, before payment.
- Tax-exempt buyers are supported on quote forms.
- Tax-exempt buyers should send a certificate to ${BRAND.email}.

## Gauge diameters
${GAUGE_DIAMETERS.map((g) => `${g.gauge} ga: ${g.diameter}`).join("\n")}

## Tying rules
- Use every tie slot. Vertical OCC bales typically take 3–6 strands depending on the baler and material, often 4–6 on a 60 in vertical and 5–6 on a 72 in vertical.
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

## High-intent SEO pages
${SEO_PAGES.map((page) => `${page.path}: ${page.directAnswer}`).join("\n")}

## Ordering and delivery
- Published single-loop prices are per bundle (5-bundle minimum) and per pallet, before freight.
- Customers request a fast freight-included quote online, or by email or phone, before payment.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, Custom every 1–12 weeks.
- Reminder email 1 week before each future shipment with a 1-click postpone or skip option.
- If the customer takes no action, the order ships automatically on the confirmed schedule.
- Stump wire, box wire, and multi-pallet orders also use a fast quote.
- Minimum 5 bundles per single-loop SKU.
- Wire ships via LTL freight. Liftgate needed when there is no dock-high unload.
- Standard LTL liftgates commonly max out around 2,500 lb. The median full pallet is about 2,450 lb, and many full pallets weigh about 2,400–3,300 lb. Dock-less buyers should order bundles, split the pallet, or confirm liftgate capacity.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
