import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Vendors",
  description: "Vendor information for Bandit Wire.",
  alternates: { canonical: "/vendors" },
};

export default function VendorsPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-2xl">
        <h1 className="text-4xl font-black text-white mb-4">Vendors</h1>
        <p className="text-gray-400 mb-6">Service and supply partners can start from the existing partner onboarding flow.</p>
        <Link href="/partners" className="btn-primary">Partner onboarding</Link>
      </div>
    </div>
  );
}
