import type { Metadata } from "next";
import VendorRfqClient from "./VendorRfqClient";
import { loadPublicVendorRfq } from "@/lib/vendor-rfq-link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Submit freight quote",
  robots: { index: false, follow: false },
};

export default async function VendorRfqPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const quote = await loadPublicVendorRfq(token);
  return <VendorRfqClient token={token} initialQuote={quote} />;
}
