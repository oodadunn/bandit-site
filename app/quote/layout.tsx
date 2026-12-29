import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Request a Freight-Included Wire Quote",
  description:
    "Request a Bandit Wire quote for single-loop bale ties, stand / stump / stem wire, or auto-tie box wire. Delivered LTL totals are confirmed before payment.",
  alternates: { canonical: "/quote" },
};

export default function QuoteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
