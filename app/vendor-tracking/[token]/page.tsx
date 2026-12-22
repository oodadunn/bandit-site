import type { Metadata } from "next";
import VendorTrackingClient from "./VendorTrackingClient";
import { loadPublicVendorTracking } from "@/lib/vendor-tracking-link";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Submit shipment tracking",
  robots: { index: false, follow: false },
};

export default async function VendorTrackingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const tracking = await loadPublicVendorTracking(token);
  return <VendorTrackingClient token={token} initialTracking={tracking} />;
}
