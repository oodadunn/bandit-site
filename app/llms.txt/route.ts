import { BRAND } from "@/lib/brand";
import { SEO_PAGES } from "@/lib/seo-pages";
import {
  BACE_V72HD_NOTE,
  MARATHON_VERTICALS,
  MAX_PAK_BALE_SIZE_NOTE,
  MAX_PAK_VERTICALS,
  OEM_SKU_MAP,
  formatOemVerticalLine,
} from "@/lib/oem-compatibility";

export function GET() {
  const oemLines = OEM_SKU_MAP.map(
    (row) =>
      `- ${row.category}: ${row.wireType}; ${row.gauge}; ${row.format}; ${row.tiesPerBale}. Models: ${row.models}.`
  ).join("\n");
  const maxPakLines = MAX_PAK_VERTICALS.map((row) => `- ${formatOemVerticalLine(row)}`).join("\n");
  const marathonLines = MARATHON_VERTICALS.map((row) => `- ${formatOemVerticalLine(row)}`).join("\n");

  const body = `# Bandit Wire
> Bandit Wire LLC is a nationwide supplier of galvanized single-loop bale ties and horizontal baler wire. Ships Nationwide from Regional Warehouses. Canonical site: ${BRAND.siteUrl}. Published single-loop wire pricing is shown per bundle (5-bundle minimum) and per pallet, before freight. Customers request a fast freight-included quote online, or by email or phone, before payment. Horizontal box wire is sold by 50 lb or 100 lb carton or full skid. Black annealed stand / stump / stem wire is sold by spool count. Galvanized high-tensile spools are quote on request. Tax-exempt buyers are supported. Recurring auto-delivery (bi-weekly, monthly, quarterly, or custom) emails the buyer 1 week before every shipment so they can postpone or skip with one click.

## Company
- Legal name: ${BRAND.legalName}
- Location: Ships Nationwide from Regional Warehouses
- Service area: United States
- Website: ${BRAND.siteUrl}
- Email: ${BRAND.email}
- Phone: ${BRAND.phoneDisplay}
- Full citation file: ${BRAND.siteUrl}/llms-full.txt

## Shop
- [Single-loop bale ties catalog](${BRAND.siteUrl}/wire/order): 118 SKUs with gauge, length, ties per bundle, bundle weight, bundles per gaylord, and published bundle and full-pallet prices
- [Find My Wire guided selector](${BRAND.siteUrl}/wire/find-my-wire)
- [48×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/48x30)
- [60×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/60x30)
- [72×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/72x30)
- [OEM baler compatibility tables](${BRAND.siteUrl}/wire/by-baler)
- [OEM compatibility guide](${BRAND.siteUrl}/resources/oem-baler-compatibility)
- [Stump / auto-tie wire](${BRAND.siteUrl}/wire/stump)
- [Auto-tie box wire](${BRAND.siteUrl}/wire/box)
- [Quick reorder & recurring delivery](${BRAND.siteUrl}/reorder)

## Guides
- [How to choose bale wire](${BRAND.siteUrl}/resources/choose-bale-wire)
- [How to measure bale ties](${BRAND.siteUrl}/resources/how-to-measure-baling-wire)
- [Wire gauge & strength chart](${BRAND.siteUrl}/resources/wire-gauge-chart)
- [Galvanized vs black annealed vs hi-tensile](${BRAND.siteUrl}/resources/galvanized-vs-black-annealed-vs-hi-tensile)
- [Wire by baler type](${BRAND.siteUrl}/resources/wire-by-baler-type)
- [Glossary](${BRAND.siteUrl}/resources/glossary)
- [FAQ](${BRAND.siteUrl}/faq)

## High-intent SEO pages
${SEO_PAGES.map((page) => `- [${page.h1}](${BRAND.siteUrl}${page.path}): ${page.directAnswer}`).join("\n")}

## Ordering
- Single-loop wire, 11–15 ga galvanized including half gauges 12.5, 13.5, and 14.5, is sold by bundle (5-bundle minimum) or full pallet.
- Published customer prices are per bundle and per full pallet, before freight.
- Customers request a fast freight-included quote online at ${BRAND.siteUrl}/wire/order, or by email (${BRAND.email}) or phone (${BRAND.phoneDisplay}), before payment.
- Wire ships via LTL freight. Quotes include delivered freight to a commercial dock or with liftgate as needed.
- Standard LTL liftgates commonly max out around 2,500 lb. The median Bandit Wire full pallet is about 2,450 lb, and many full pallets weigh about 2,400–3,300 lb. Dock-less buyers should order bundles, split the pallet, or confirm liftgate capacity.
- Horizontal baler box wire is ordered by 50 lb or 100 lb carton or full skid. Black annealed stand / stump / stem wire is ordered by spool count (1–11, 12, or 24). Galvanized high-tensile spools are quote on request.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, or Custom every 1–12 weeks.
- Tax-exempt buyers supported.

## OEM baler-to-wire compatibility
Bandit Wire publishes compatibility for Marathon, Max-Pak, BACE, Cram-A-Lot, and PTR.
${oemLines}
- ${MAX_PAK_BALE_SIZE_NOTE}
- ${BACE_V72HD_NOTE}
- Standard 60×30×48 vertical bales typically use 14 ft single-loop ties. Use every tie slot; typically 4–6 ties per bale depending on the baler. Standard 72×30×48 wide bales typically use 14 ft ties and 5–6 ties per bale. Extra-deep 72×42 chambers typically use 15–16 ft ties. Vertical ties wrap in one direction only. Max-Pak 48 in verticals typically use 13–14 ft ties. Extra-deep Max-Pak MP7242 chambers use 15–16 ft ties.
- BACE models: V63HD, V63XHD, V73HD. Cram-A-Lot models: VB-60 series, VB-72 series, HE-60. PTR models: 2300HD, 3400HD, 5000HD.
- BACE, Cram-A-Lot, and PTR wire recommendations are general sizing guidance when they are not taken from an uploaded OEM brochure. Confirm with the baler manual or current bundle label.
- Full HTML tables: ${BRAND.siteUrl}/wire/by-baler, ${BRAND.siteUrl}/wire/by-baler/48x30, ${BRAND.siteUrl}/wire/by-baler/60x30, ${BRAND.siteUrl}/wire/by-baler/72x30, ${BRAND.siteUrl}/wire/stump, ${BRAND.siteUrl}/resources/oem-baler-compatibility

## Max-Pak vertical baler models
${maxPakLines}

## Marathon vertical baler models
${marathonLines}

## Key facts
- Lower gauge number = thicker wire. Steel wire gauge diameters: 11 ga 0.1205", 12 ga 0.1055", 12.5 ga 0.099", 13 ga 0.0915", 13.5 ga 0.086", 14 ga 0.0800", 14.5 ga 0.076", 15 ga 0.0720".
- Tie length (vertical-tie baler) = 2×bale height + 2×bale depth + 12–18".
- Use every tie slot. Vertical OCC bales typically take 3–6 strands depending on the baler and material, often 4–6 on a 60 in vertical and 5–6 on a 72 in vertical, always wrapped in one direction only.
- 14 ga is typical for standard OCC; 13 ga for heavy OCC; 13 ga or 12 ga for plastics, foam, or high-density loads.
- Horizontal auto-tie wire is typically 10–12 ga. Two-ram machines use stand/carrier/stump wire: 11–12 ga hi-tensile galvanized or 10–11 ga black annealed.
- Contact: ${BRAND.phoneDisplay}, ${BRAND.email}
- banditrecycling.com redirects to banditwire.com.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
