import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Quick Reorder & Auto-Delivery",
  description:
    "Reload the last single-loop SKUs or set bi-weekly, monthly, quarterly, or custom auto-delivery. Bandit Wire emails you 1 week before every shipment.",
  alternates: { canonical: "/reorder" },
};

export default function ReorderLayout({ children }: { children: React.ReactNode }) {
  return children;
}
