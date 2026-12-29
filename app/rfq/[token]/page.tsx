import type { Metadata } from "next";
import BuyerRfqClient from "./BuyerRfqClient";
import { loadPublicBuyerRfq } from "@/lib/one-off-rfq";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Quote Request",
  robots: { index: false, follow: false },
};

export default async function BuyerRfqPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const rfq = await loadPublicBuyerRfq(token);
  return <BuyerRfqClient token={token} initialRfq={rfq} />;
}
