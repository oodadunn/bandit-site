import type { Metadata } from "next";
import VendorPricingMagicClient from "./VendorPricingMagicClient";
import { loadPublicVendorPricing, vendorPricingContact } from "@/lib/vendor-pricing-magic-link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor pricing update",
  robots: { index: false, follow: false },
};

export default async function VendorPricingMagicPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const pricing = await loadPublicVendorPricing(token);
  return <VendorPricingMagicClient token={token} initialPricing={pricing} contact={vendorPricingContact()} />;
}
