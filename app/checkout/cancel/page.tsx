import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Checkout canceled",
  robots: { index: false, follow: false },
};

export default function CheckoutCancelPage() {
  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-2xl">
        <div className="badge-green mb-4">Checkout</div>
        <h1 className="text-4xl font-black text-white mb-4">Checkout canceled</h1>
        <p className="text-gray-400 mb-8">
          No payment was taken. You can return to the catalog, restart card or ACH checkout, or request a quote for custom freight, stump wire, or multi-pallet orders.
        </p>
        <div className="flex flex-wrap gap-3">
          <Link href="/wire/order" className="btn-primary">Return to catalog</Link>
          <Link href="/quote" className="btn-secondary">Request Quote</Link>
        </div>
      </div>
    </div>
  );
}
