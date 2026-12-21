import type { Metadata } from "next";
import PurchaseOrdersClient from "./PurchaseOrdersClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Purchase orders | Bandit Wire Admin",
  robots: { index: false, follow: false },
};

export default function AdminPurchaseOrdersPage() {
  return <PurchaseOrdersClient />;
}
