import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Get a Free Quote | Bandit Wire",
  description:
    "Request a Bandit Wire quote for bale ties, stump wire, recurring delivery, or baler service.",
  alternates: { canonical: "/quote" },
};

export default function QuoteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
