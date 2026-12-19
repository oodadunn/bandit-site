import { BRAND } from "@/lib/brand";
import { BALER_WIRE_MATRIX, GAUGE_DIAMETERS, SITE_FAQS } from "@/lib/education";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export function GET() {
  const skuTable = [
    "SKU | gauge | length_ft | ties_per_bundle | lb_per_bundle | bundles_per_gaylord",
    ...WIRE_CATALOG.map((p) => `${p.sku} | ${p.gaugeLabel} | ${p.lengthFt} | ${p.tiesPerBundle} | ${p.weightLb} | ${p.bundlesPerGaylord ?? "straight"}`),
  ].join("\n");

  const body = `# Bandit Wire full index
> ${BRAND.legalName}. Quote-on-request catalog. No vendor costs or margins are published.

## Contact
- ${BRAND.phoneDisplay}
- ${BRAND.email}
- ${BRAND.siteUrl}

## SKU table
${skuTable}

## Gauge diameters
${GAUGE_DIAMETERS.map((g) => `${g.gauge} ga: ${g.diameter}`).join("\n")}

## Baler type matrix
${BALER_WIRE_MATRIX.map((r) => `${r.baler}: ${r.format}; ${r.gauge}`).join("\n")}

## FAQ
${SITE_FAQS.map((f) => `Q: ${f.q}\nA: ${f.a}`).join("\n\n")}

## Ordering and delivery
- Pricing is quote-on-request.
- Minimum 5 bundles per single-loop SKU.
- Recurring cadences: Bi-Weekly, Monthly, Quarterly, Custom.
- Reminder email 1 week before shipment; one-click postpone.
- Freight quoted separately. Liftgate needed when there is no dock-high unload.
`;
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
