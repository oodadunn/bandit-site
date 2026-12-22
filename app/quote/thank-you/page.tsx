import type { Metadata } from "next";
import QuoteThankYou from "@/components/QuoteThankYou";

export const metadata: Metadata = {
  title: "Thanks for Your Quote Request",
  description:
    "Bandit Wire received your freight-included quote request. We will confirm LTL freight and email the delivered total before you pay.",
  robots: { index: false, follow: false },
  alternates: { canonical: "/quote/thank-you" },
};

export default async function QuoteThankYouPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string }>;
}) {
  const params = await searchParams;
  return <QuoteThankYou fallbackReference={params.ref} />;
}
