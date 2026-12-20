"use client";

import { applyRetailSnapshot, type PublishedRetailSnapshot } from "@/lib/pricing";

export default function RetailPricingProvider({
  snapshot,
  children,
}: {
  snapshot: PublishedRetailSnapshot;
  children: React.ReactNode;
}) {
  applyRetailSnapshot(snapshot);
  return children;
}
