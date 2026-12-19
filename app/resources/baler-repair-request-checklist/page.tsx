import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Baler Repair Request Checklist",
  alternates: { canonical: "/resources/baler-repair-request-checklist" },
};

export default function RepairChecklistPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-3xl">
        <h1 className="text-4xl font-black text-white mb-4">Baler repair request checklist</h1>
        <ul className="list-disc pl-5 text-gray-400 space-y-2 mb-8">
          <li>Baler make, model, and serial number</li>
          <li>What the machine is doing or not doing</li>
          <li>Site address and receiving hours</li>
          <li>Photos of the fault if it is safe to take them</li>
        </ul>
        <Link href="/quote" className="btn-primary">Get a quote</Link>
      </div>
    </div>
  );
}
