import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "How to Plan Bale Wire Reorders",
  alternates: { canonical: "/resources/plan-bale-wire-reorders" },
};

export default function PlanReordersPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-3xl">
        <h1 className="text-4xl font-black text-white mb-4">How to plan bale wire reorders</h1>
        <div className="space-y-4 text-gray-400 leading-relaxed">
          <p>Count bales per day, ties per bale, and ties per bundle. Round up to whole bundles and keep a buffer so the baler never sits waiting on wire.</p>
          <p>Existing customers can set Bi-Weekly, Monthly, Quarterly, or Custom auto-delivery. Bandit Wire emails a reminder 1 week before every shipment so you can postpone with one click.</p>
        </div>
        <Link href="/reorder" className="btn-primary mt-8 inline-flex">Open Quick Reorder</Link>
      </div>
    </div>
  );
}
