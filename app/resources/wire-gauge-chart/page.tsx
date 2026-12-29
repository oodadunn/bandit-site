import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";
import { GAUGE_DIAMETERS } from "@/lib/education";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";

export const metadata: Metadata = {
  title: "Baling Wire Gauge Chart and Typical Strength Ranges",
  description: "Steel wire gauge diameters for 10–15 ga baling wire, including half gauges, plus typical published break-strength ranges.",
  alternates: { canonical: "/resources/wire-gauge-chart" },
};

const FAQS = [
  { q: "What is the difference between 13 gauge and 14 gauge bale ties?", a: "13 gauge is thicker than 14 gauge. Lower gauge numbers mean thicker wire. Diameter for 13 ga steel wire is 0.0915 in; 14 ga is 0.0800 in." },
  { q: "What is a half-gauge bale tie?", a: "A half gauge sits between two whole gauges. Steel wire gauge diameters are 0.099 in for 12.5 ga, 0.086 in for 13.5 ga, and 0.076 in for 14.5 ga. Bandit Wire lists 12.5, 13.5, and 14.5 ga SKUs in the catalog." },
];

export default function GaugeChartPage() {
  return (
    <GuideShell
      title="Wire gauge and strength chart"
      description="Lower gauge number = thicker wire. Diameters below are steel wire gauge, not AWG."
      path="/resources/wire-gauge-chart"
      faqs={FAQS}
    >
      <p id="gauge-chart">Steel wire gauge diameters used for baling wire. These are reference values, not Bandit mill certificates.</p>
      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <caption className="sr-only">Steel wire gauge diameters</caption>
          <thead>
            <tr className="bg-[#111] text-left text-gray-400">
              <th scope="col" className="px-4 py-3">Gauge</th>
              <th scope="col" className="px-4 py-3">Diameter</th>
            </tr>
          </thead>
          <tbody>
            {GAUGE_DIAMETERS.map((row) => (
              <tr key={row.gauge} className="border-t border-white/5">
                <th scope="row" className="px-4 py-3 text-white text-left">
                  <WireGaugeIndicator gauge={row.gauge} alignLabel />
                </th>
                <td className="px-4 py-3">{row.diameter}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Published galvanized single-loop break-strength ranges vary by maker. Typical cited ranges include about 850–1,050 lb for 11 ga, 600–800 lb for 12 ga, 450–600 lb for 13 ga, and 300–450 lb for 14 ga. Treat these as industry ranges until a supplier certificate is published for a specific SKU.</p>
      <p>Tensile strength is measured in psi of the steel. Break or load strength is pounds of force on the wire. AWG charts are a different diameter system and should not be used to identify baling-wire gauge.</p>
      <p>
        Open a gauge hub for catalog SKUs:{" "}
        <a href="/wire/gauge/11-gauge">11 ga</a>,{" "}
        <a href="/wire/gauge/12-gauge">12 ga</a>,{" "}
        <a href="/wire/gauge/13-gauge">13 ga</a>,{" "}
        <a href="/wire/gauge/14-gauge">14 ga</a>. Compare the four primary gauges on the{" "}
        <a href="/resources/11-vs-12-vs-13-vs-14-gauge-baling-wire">11 vs 12 vs 13 vs 14 gauge guide</a>.
      </p>
    </GuideShell>
  );
}
