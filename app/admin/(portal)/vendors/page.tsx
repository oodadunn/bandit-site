import type { Metadata } from "next";
import VendorsAdminClient from "./VendorsAdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendors | Bandit Wire Admin",
  robots: { index: false, follow: false },
};

export default function AdminVendorsPage() {
  return <VendorsAdminClient />;
}
