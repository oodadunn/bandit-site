import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";
import ImageSlot from "@/components/ImageSlot";
import { WIRE_CATALOG } from "@/lib/wire-catalog";

export const metadata: Metadata = {
  title: "Gaylord and Pallet Delivery for Bale Ties",
  description: "Plan receiving with bundle weights, gaylord counts, dock vs liftgate notes, and standard LTL liftgate weight limits.",
  alternates: { canonical: "/resources/gaylord-pallet-delivery" },
};

const EXAMPLES = ["BW-SL-14GV-14F-250", "BW-SL-13GV-14F-125", "BW-SL-12GV-14F-125", "BW-SL-11GV-14F-125"]
  .map((sku) => WIRE_CATALOG.find((p) => p.sku === sku))
  .filter(Boolean);

export default function DeliveryGuidePage() {
  return (
    <GuideShell
      title="Gaylord and pallet delivery"
      description="Use catalog bundle weights and gaylord counts to plan receiving. Freight is quoted separately."
      path="/resources/gaylord-pallet-delivery"
      faqs={[
        { q: "How many bundles come in a gaylord?", a: "It depends on the SKU. Each catalog row lists bundles per gaylord and bundle weight." },
        { q: "Do I need a liftgate for delivery?", a: "If you have no dock-high door or forklift that can unload a pallet from the truck, a liftgate is usually required. Standard LTL liftgates commonly max out around 2,500 lb. A median Bandit Wire full pallet is about 2,450 lb, and many full pallets weigh about 2,400–3,300 lb, so dock-less buyers should order bundles, split the pallet, or confirm the carrier liftgate capacity." },
      ]}
    >
      <ImageSlot slot="pallet-freight" />
      <p>Gaylord weight is approximately bundles per gaylord × bundle weight. Use the catalog for the exact SKU.</p>
      <div className="overflow-x-auto rounded-xl border border-[#1F2937]">
        <table className="w-full text-sm">
          <caption className="sr-only">Example gaylord weights for common 14 ft SKUs</caption>
          <thead>
            <tr className="bg-[#111] text-left text-gray-400">
              <th scope="col" className="px-4 py-3">SKU</th>
              <th scope="col" className="px-4 py-3">Bundle weight (lb)</th>
              <th scope="col" className="px-4 py-3">Bundles / gaylord</th>
              <th scope="col" className="px-4 py-3">Approx. gaylord weight (lb)</th>
            </tr>
          </thead>
          <tbody>
            {EXAMPLES.map((p) => p && (
              <tr key={p.sku} className="border-t border-white/5">
                <th scope="row" className="px-4 py-3 text-white">{p.sku}</th>
                <td className="px-4 py-3">{p.weightLb}</td>
                <td className="px-4 py-3">{p.bundlesPerGaylord ?? "Straight bundle"}</td>
                <td className="px-4 py-3">{p.bundlesPerGaylord ? (p.bundlesPerGaylord * p.weightLb).toFixed(1) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>Tell us whether the site has a dock-high door, forklift, or needs a liftgate. Bandit Wire confirms freight after the quote request.</p>
      <p>Standard LTL liftgates commonly max out around 2,500 lb. Bandit Wire&apos;s median full pallet is about 2,450 lb, and many catalog full pallets weigh about 2,400–3,300 lb. If the site has no dock or forklift, order bundles, split the pallet, or confirm the carrier&apos;s liftgate capacity before relying on liftgate delivery.</p>
    </GuideShell>
  );
}
