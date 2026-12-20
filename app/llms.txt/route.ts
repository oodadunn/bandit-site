import { BRAND } from "@/lib/brand";
import { MAX_PAK_BALE_SIZE_NOTE, MAX_PAK_VERTICALS, OEM_SKU_MAP, formatOemVerticalLine } from "@/lib/oem-compatibility";

export function GET() {
  const oemLines = OEM_SKU_MAP.map(
    (row) =>
      `- ${row.category}: ${row.wireType}; ${row.gauge}; ${row.format}; ${row.tiesPerBale}. Models: ${row.models}.`
  ).join("\n");
  const maxPakLines = MAX_PAK_VERTICALS.map((row) => `- ${formatOemVerticalLine(row)}`).join("\n");

  const body = `# Bandit Wire
> ${BRAND.legalName} sells galvanized single-loop bale ties (118 SKUs, 11–15 ga incl. half gauges, 7–22 ft) and stump/auto-tie wire spools for horizontal balers. Baler sales, leasing and repair are secondary services. Single-loop catalog SKUs have published online retail prices per bundle and per full pallet. Checkout accepts credit card and ACH Direct Debit for one-time orders and recurring auto-delivery. Recurring customers receive a reminder 7 days before every shipment with a 1-click postpone option.

## Shop
- [Single-loop bale ties catalog](${BRAND.siteUrl}/wire/order): all SKUs with gauge, length, ties per bundle, bundle weight, bundles per gaylord, and retail prices
- [Find My Wire guided selector](${BRAND.siteUrl}/wire/find-my-wire)
- [48×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/48x30)
- [60×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/60x30)
- [72×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/72x30)
- [OEM baler compatibility tables](${BRAND.siteUrl}/wire/by-baler)
- [Stump / auto-tie wire](${BRAND.siteUrl}/wire/stump)
- [Quick reorder & recurring delivery](${BRAND.siteUrl}/reorder)

## Guides
- [How to measure bale ties](${BRAND.siteUrl}/resources/how-to-measure-baling-wire)
- [Wire gauge & strength chart](${BRAND.siteUrl}/resources/wire-gauge-chart)
- [Galvanized vs black annealed vs hi-tensile](${BRAND.siteUrl}/resources/galvanized-vs-black-annealed-vs-hi-tensile)
- [Wire by baler type](${BRAND.siteUrl}/resources/wire-by-baler-type)
- [How to choose bale wire](${BRAND.siteUrl}/resources/choose-bale-wire)
- [Glossary](${BRAND.siteUrl}/resources/glossary)
- [FAQ](${BRAND.siteUrl}/faq)

## OEM baler-to-wire compatibility
Bandit Wire publishes compatibility for Marathon, Max-Pak, BACE, Cram-A-Lot, and PTR.
${oemLines}
- ${MAX_PAK_BALE_SIZE_NOTE}
- Standard 60×30×48 vertical bales typically use 14 ft single-loop ties, 4–5 ties per bale. Standard 72×30×48 wide bales typically use 14 ft ties, 5–6 ties per bale. Vertical ties wrap in one direction only, never bidirectional. Max-Pak 48 in verticals typically use 13–14 ft ties. Extra-deep Max-Pak MP7242 chambers use 15–16 ft ties.
- Full HTML tables: ${BRAND.siteUrl}/wire/by-baler, ${BRAND.siteUrl}/wire/by-baler/48x30, ${BRAND.siteUrl}/wire/by-baler/60x30, ${BRAND.siteUrl}/wire/by-baler/72x30, ${BRAND.siteUrl}/wire/stump

## Max-Pak vertical baler models
${maxPakLines}

## Key facts
- Lower gauge number = thicker wire. Steel wire gauge diameters: 11 ga 0.1205", 12 ga 0.1055", 13 ga 0.0915", 14 ga 0.0800".
- Tie length (vertical-tie baler) = 2×bale height + 2×bale depth + 12–18".
- Standard 60×30×48 vertical bales typically use 14 ft ties, 4–5 per bale. Standard 72×30×48 wide bales typically use 14 ft ties, 5–6 per bale. Ties wrap in one direction only.
- Horizontal auto-tie wire is typically 10–12 ga. Two-ram wire is typically 11–12 ga galvanized hi-tensile.
- Wire retail prices are published per bundle and per full pallet, before freight. LTL freight is confirmed prior to dispatch or billed on a custom freight quote.
- Request Quote remains available for custom freight, stump wire, and multi-pallet quotes.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, or Custom every 1–12 weeks.
- Optional tax-exempt B2B checkout is available; checkout is never blocked if exemption details are left blank.
- Contact: ${BRAND.phoneDisplay}, ${BRAND.email}
- banditrecycling.com redirects to banditwire.com.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
