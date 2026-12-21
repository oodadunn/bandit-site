import type { Metadata } from "next";
import GuideShell from "@/components/GuideShell";
import ImageSlot from "@/components/ImageSlot";
import { AUTO_DELIVERY_COPY } from "@/lib/auto-delivery";

export const metadata: Metadata = {
  title: "Reorder and Auto-Delivery for Bale Ties",
  description: "Quick reorder, recurring cadences, and the 1-week postpone notice.",
  alternates: { canonical: "/resources/reorder-and-auto-delivery" },
};

export default function ReorderGuidePage() {
  return (
    <GuideShell
      title="Reorder and auto-delivery"
      description="Existing customers can repeat a previous request or set a recurring cadence."
      path="/resources/reorder-and-auto-delivery"
      faqs={[{ q: "How does recurring delivery and the 1-week postpone notice work?", a: AUTO_DELIVERY_COPY.reminder }]}
    >
      <ImageSlot slot="pallet-freight" />
      <p>Open Quick Reorder to reload the last SKUs on this device or review account order history. Choose one-time or recurring delivery with Bi-Weekly, Monthly, Quarterly, or Custom cadence.</p>
      <p>{AUTO_DELIVERY_COPY.reminder}</p>
      <p>{AUTO_DELIVERY_COPY.paymentReady}</p>
      <p>Published bundle and pallet prices are the wire subtotal before freight. Request a fast freight-included quote online, or by email or phone, before payment. Recurring cadence still includes the 1-week postpone notice.</p>
    </GuideShell>
  );
}
