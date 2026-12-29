import type { Metadata } from "next";
import VendorOneOffRfqClient from "./VendorOneOffRfqClient";
import { loadPublicVendorRfq } from "@/lib/one-off-rfq";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor Quote",
  robots: { index: false, follow: false },
};

export default async function VendorOneOffRfqPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const rfq = await loadPublicVendorRfq(token);
  return <VendorOneOffRfqClient token={token} initialRfq={rfq} />;
}
