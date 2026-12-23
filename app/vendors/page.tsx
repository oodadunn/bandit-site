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
        <p className="text-gray-400 mb-6">Wire suppliers can submit a setup packet with company, remittance, warehouse, and logistics details. No login required.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/vendors/apply" className="btn-primary">Vendor setup packet</Link>
          <Link href="/vendor" className="rounded-md border border-white/15 px-4 py-2 text-sm font-semibold text-white">Vendor Portal</Link>
          <Link href="/partners" className="rounded-md border border-white/15 px-4 py-2 text-sm font-semibold text-white">Partner onboarding</Link>
        </div>
      </div>
    </div>
  );
}
