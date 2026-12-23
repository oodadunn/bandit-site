import type { Metadata } from "next";
import VendorApplyClient from "./VendorApplyClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor Setup Packet",
  description: "Submit company, remittance, warehouse, and logistics details for Bandit Wire purchasing.",
  alternates: { canonical: "/vendors/apply" },
  robots: { index: false, follow: false },
};

export default async function VendorApplyPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  return <VendorApplyClient token={token ?? null} />;
}
