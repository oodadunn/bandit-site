import type { Metadata } from "next";
import RfqsAdminClient from "./RfqsAdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "RFQs | Bandit Wire Admin",
  robots: { index: false, follow: false },
};

export default function AdminRfqsPage() {
  return <RfqsAdminClient />;
}
