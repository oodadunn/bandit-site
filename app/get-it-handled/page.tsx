import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Get it handled",
  alternates: { canonical: "/get-it-handled" },
};

export default function GetItHandledPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-2xl">
        <h1 className="text-4xl font-black text-white mb-4">Get it handled</h1>
        <p className="text-gray-400 mb-6">Shop wire, request a quote, or send a baler service request.</p>
        <div className="flex gap-3">
          <Link href="/wire" className="btn-primary">Shop Wire</Link>
          <Link href="/quote" className="btn-secondary">Get a Quote</Link>
        </div>
      </div>
    </div>
  );
}
