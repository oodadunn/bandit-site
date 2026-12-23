import type { Metadata } from "next";
import VendorPortalClient from "./VendorPortalClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vendor Portal",
  robots: { index: false, follow: false },
};

export default function VendorPortalPage() {
  return <VendorPortalClient />;
}
