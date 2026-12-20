import type { Metadata } from "next";
import Link from "next/link";
import { formatUsdFromCents } from "@/lib/pricing";
import { getStripe } from "@/lib/stripe";
import ManageBillingButton from "./ManageBillingButton";

export const metadata: Metadata = {
  title: "Checkout complete",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function CheckoutSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;
  const stripe = getStripe();
  let summary: {
    mode: string;
    email: string | null;
    total: string | null;
    paymentStatus: string | null;
    items: string | null;
    cadence: string | null;
    shipping: string | null;
  } | null = null;
  let loadError = "";

  if (sessionId && stripe) {
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId, {
        expand: ["line_items"],
      });
      const shipping = session.collected_information?.shipping_details;
      summary = {
        mode: session.mode === "subscription" ? "Recurring auto-delivery" : "One-time order",
        email: session.customer_details?.email ?? session.customer_email ?? null,
        total: session.amount_total != null ? formatUsdFromCents(session.amount_total) : null,
        paymentStatus: session.payment_status,
        items:
          session.line_items?.data
            .map((item) => `${item.quantity ?? 0} × ${item.description || "Wire"}`)
            .join(", ") || session.metadata?.items || null,
        cadence: session.metadata?.cadence_label || session.metadata?.cadence || null,
        shipping: shipping?.address
          ? [shipping.name, shipping.address.line1, shipping.address.city, shipping.address.state, shipping.address.postal_code]
              .filter(Boolean)
              .join(", ")
          : null,
      };
    } catch (error) {
      console.error("checkout success lookup failed", error);
      loadError = "We could not load this Checkout session. If you completed payment, a confirmation email is on the way.";
    }
  } else if (sessionId && !stripe) {
    loadError = "Checkout confirmation is unavailable until Stripe is configured.";
  }

  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-2xl">
        <div className="badge-green mb-4">Checkout</div>
        <h1 className="text-4xl font-black text-white mb-4">Thank you. Your order is in.</h1>
        {loadError && <p className="text-sm text-gray-400 mb-6">{loadError}</p>}
        {summary && (
          <div className="card-dark space-y-3 mb-6">
            <p className="text-white font-semibold">{summary.mode}</p>
            {summary.email && <p className="text-sm text-gray-400">Confirmation sent to {summary.email}</p>}
            {summary.items && <p className="text-sm text-gray-300">{summary.items}</p>}
            {summary.cadence && summary.mode !== "One-time order" && (
              <p className="text-sm text-gray-400">Cadence: {summary.cadence}</p>
            )}
            {summary.total && <p className="text-sm text-white">Wire total before freight: {summary.total}</p>}
            {summary.paymentStatus && <p className="text-sm text-gray-500">Payment status: {summary.paymentStatus}</p>}
            {summary.shipping && <p className="text-sm text-gray-400">Ship to: {summary.shipping}</p>}
          </div>
        )}
        {!sessionId && (
          <p className="text-sm text-gray-400 mb-6">If you just completed Checkout, open this page from the Stripe success redirect so we can show the order summary.</p>
        )}
        <div className="card-dark mb-6">
          <p className="text-sm text-gray-300 leading-relaxed">
            Recurring customers receive an email 7 days before every future shipment with a 1-click postpone option. If you take no action, the order ships automatically on schedule using your saved payment method.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          {sessionId ? <ManageBillingButton sessionId={sessionId} /> : null}
          <Link href="/reorder" className="btn-secondary">Quick Reorder</Link>
          <Link href="/wire/order" className="btn-ghost-green">Back to catalog</Link>
        </div>
      </div>
    </div>
  );
}
