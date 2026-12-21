import type { Metadata } from "next";
import SalesOrderClient from "./SalesOrderClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sales Order | Bandit Wire LLC",
  robots: { index: false, follow: false },
};

export default async function SalesOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <SalesOrderClient token={token} />;
}
