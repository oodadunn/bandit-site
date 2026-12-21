import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Service Coverage | All 50 States | Bandit Wire",
  description: "Nationwide baler repair service with local technicians in all 50 states. Fast response, 24/7 emergency dispatch, and preventive maintenance coverage across the US.",
  alternates: { canonical: "/service-area" },
};

export default function ServiceAreaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
