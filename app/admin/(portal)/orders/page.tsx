import type { Metadata } from "next";
import OrdersClient from "./OrdersClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Orders | Bandit Wire Admin",
  robots: { index: false, follow: false },
};

export default function AdminOrdersPage() {
  return <OrdersClient />;
}
