import type { Metadata } from "next";
import AdminPricingClient from "./AdminPricingClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Pricing | Bandit Wire Admin",
  robots: { index: false, follow: false },
};

export default async function AdminPricingPage({
  searchParams,
}: {
  searchParams: Promise<{ submission?: string; token?: string; vendor?: string; upload?: string }>;
}) {
  const params = await searchParams;
  return (
    <AdminPricingClient
      initialSubmissionId={params.submission ?? null}
      initialVendorId={params.vendor ?? null}
      startUpload={params.upload === "1" || Boolean(params.vendor)}
    />
  );
}
