import type { Metadata } from "next";
import VendorLoginClient from "./VendorLoginClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor Portal sign-in",
  robots: { index: false, follow: false },
};

export default async function VendorLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string }>;
}) {
  const { email } = await searchParams;
  return <VendorLoginClient initialEmail={email ?? ""} />;
}
