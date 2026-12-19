import { BRAND } from "@/lib/brand";

export function GET() {
  const body = `# Bandit Wire
> ${BRAND.legalName} sells galvanized single-loop bale ties (118 SKUs, 11–15 ga incl. half gauges, 7–22 ft) and stump/auto-tie wire spools for horizontal balers. Baler sales, leasing and repair are secondary services. Single-loop catalog SKUs have published online retail pricing: $1.90/lb under a full pallet and $1.76/lb at full-pallet quantity. Checkout accepts credit card and ACH Direct Debit for one-time orders and recurring auto-delivery. Recurring customers receive a reminder 7 days before every shipment with a 1-click postpone option.

## Shop
- [Single-loop bale ties catalog](${BRAND.siteUrl}/wire/order): all SKUs with gauge, length, ties per bundle, bundle weight, bundles per gaylord, and retail prices
- [60×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/60x30)
- [72×30 vertical baler wire](${BRAND.siteUrl}/wire/by-baler/72x30)
- [Stump / auto-tie wire](${BRAND.siteUrl}/wire/stump)
- [Quick reorder & recurring delivery](${BRAND.siteUrl}/reorder)

## Guides
- [How to measure bale ties](${BRAND.siteUrl}/resources/how-to-measure-baling-wire)
- [Wire gauge & strength chart](${BRAND.siteUrl}/resources/wire-gauge-chart)
- [Galvanized vs black annealed vs hi-tensile](${BRAND.siteUrl}/resources/galvanized-vs-black-annealed-vs-hi-tensile)
- [Wire by baler type](${BRAND.siteUrl}/resources/wire-by-baler-type)
- [Glossary](${BRAND.siteUrl}/resources/glossary)
- [FAQ](${BRAND.siteUrl}/faq)

## Key facts
- Lower gauge number = thicker wire. Steel wire gauge diameters: 11 ga 0.1205", 12 ga 0.1055", 13 ga 0.0915", 14 ga 0.0800".
- Tie length (vertical-tie baler) = 2×bale height + 2×bale depth + 12–18".
- Standard 60×30×48 and 72×30×48 vertical bales typically use 14 ft ties.
- Horizontal auto-tie wire is typically 10–12 ga. Two-ram wire is typically 11–12 ga galvanized hi-tensile.
- Wire retail prices are before freight. LTL freight is confirmed prior to dispatch or billed on a custom freight quote.
- Request Quote remains available for custom freight, stump wire, and multi-pallet quotes.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, or Custom every 1–12 weeks.
- Contact: ${BRAND.phoneDisplay}, ${BRAND.email}
- banditrecycling.com redirects to banditwire.com.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
