import type { Metadata } from "next";
import VendorPricingClient from "./VendorPricingClient";
import { getVendorProfile, latestApprovedVendorCosts } from "@/lib/vendor-pricing-store";
import { verifyVendorMagicToken } from "@/lib/vendor-pricing-tokens";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor pricing update",
  robots: { index: false, follow: false },
};

export default async function VendorPricingPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  const verified = verifyVendorMagicToken(token);
  if (!verified.ok) {
    return (
      <div className="bg-[#0A0A0A] py-16">
        <div className="container-site max-w-xl">
          <h1 className="text-3xl font-black text-white mb-3">Vendor pricing link</h1>
          <p className="text-gray-400">{verified.error} Ask Bandit Wire for a fresh link.</p>
        </div>
      </div>
    );
  }

  const vendor = await getVendorProfile(verified.payload.vendorId);
  if (!vendor || !vendor.active) {
    return (
      <div className="bg-[#0A0A0A] py-16">
        <div className="container-site max-w-xl">
          <h1 className="text-3xl font-black text-white mb-3">Vendor pricing link</h1>
          <p className="text-gray-400">This vendor profile is inactive. Ask Bandit Wire for a fresh link.</p>
        </div>
      </div>
    );
  }

  const last = await latestApprovedVendorCosts();

  return (
    <VendorPricingClient
      token={token!}
      vendorName={vendor.vendor_name}
      contactName={vendor.contact_name}
      current={{
        fullPalletPerLb: last?.parsed_full_pallet_per_lb ?? null,
        underPalletPerLb: last?.parsed_under_pallet_per_lb ?? null,
        stumpPerSpool: last?.parsed_stump_per_spool ?? null,
        boxPer100lb: last?.parsed_box_per_100lb ?? null,
        effectiveDate: last?.effective_date ?? null,
      }}
    />
  );
}
