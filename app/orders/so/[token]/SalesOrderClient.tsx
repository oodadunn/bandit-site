"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import {
  COMMERCIAL_TERMS_PATH,
  COMMERCIAL_TERMS_URL,
  SALES_ORDER_TERMS_SUMMARY,
} from "@/lib/commercial-terms";
import { formatUsdFromCents } from "@/lib/pricing";
import { SALES_ORDER_LOGO_ALT, SALES_ORDER_LOGO_SRC } from "@/lib/sales-order-brand";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

type SalesOrder = {
  sales_order_number: string | null;
  customer_name: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  delivery_address: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_zip: string | null;
  receiving_label: string;
  customer_notes: string | null;
  tax_exempt_note: string | null;
  payment_terms: string;
  customer_delivered_total_cents: number | null;
  signed: boolean;
  sales_order_signed_by_name: string | null;
  sales_order_signed_by_title: string | null;
  sales_order_signed_at: string | null;
  sales_order_signature_ip: string | null;
  stripe_invoice_url: string | null;
  stripe_payment_status: string | null;
  stripe_payment_method_type: string | null;
  paid: boolean;
  payment_processing: boolean;
  payment_required: boolean;
  items: Array<{
    product_id: string;
    product_name: string;
    gauge: string | null;
    length_ft: number | null;
    package_label: string | null;
    quantity: number;
  }>;
};

function formatSignedTimestamp(iso: string): { central: string; utc: string } {
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = {
    weekday: "short",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  };
  return {
    central: new Intl.DateTimeFormat("en-US", { ...options, timeZone: "America/Chicago" }).format(date),
    utc: new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" }).format(date),
  };
}

function paymentConfirmationCopy(order: SalesOrder): string {
  if (order.paid) {
    return order.stripe_payment_method_type === "us_bank_account" ? "Paid via ACH" : "Paid via Card";
  }
  if (order.payment_processing) return "ACH Initiated & Processing";
  if (!order.payment_required) return "Payment is due on approved Net Terms.";
  return "Payment pending";
}

function AcceptAndPayForm({
  token,
  order,
  accountExists,
  embeddedPaymentAvailable,
  paymentIntentId,
  onComplete,
  stripe,
  elements,
}: {
  token: string;
  order: SalesOrder;
  accountExists: boolean;
  embeddedPaymentAvailable: boolean;
  paymentIntentId: string | null;
  onComplete: (next: SalesOrder, extras: { accountReady: boolean; magicLinkSent: boolean }) => void;
  stripe?: ReturnType<typeof useStripe>;
  elements?: ReturnType<typeof useElements>;
}) {
  const [name, setName] = useState(order.sales_order_signed_by_name || "");
  const [title, setTitle] = useState(order.sales_order_signed_by_title || "");
  const [agreed, setAgreed] = useState(false);
  const [createAccount, setCreateAccount] = useState(!accountExists);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  const totalLabel =
    order.customer_delivered_total_cents != null ? formatUsdFromCents(order.customer_delivered_total_cents) : "";
  const payNow = Boolean(order.payment_required && embeddedPaymentAvailable && !order.paid && !order.payment_processing);
  const buttonLabel = payNow
    ? `Accept Sales Order & Pay ${totalLabel}`
    : order.signed
      ? `Pay ${totalLabel}`
      : "Accept Sales Order";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const nextIssues: FieldIssue[] = [];
    if (!order.signed) {
      if (!name.trim()) nextIssues.push({ id: "name", message: "Enter the signer full name", targetId: "sales-order-signer-name" });
      if (!agreed) nextIssues.push({ id: "agreed", message: "Accept the Sales Order and Commercial Terms & Conditions", targetId: "sales-order-agreed" });
    }
    if (nextIssues.length) {
      setIssues(nextIssues);
      setError("");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setBusy(true);
    setError("");
    try {

      if (payNow) {
        if (!stripe || !elements) throw new Error("Payment form is still loading. Please wait a moment and try again.");
        const submitted = await elements.submit();
        if (submitted.error) throw new Error(submitted.error.message || "Please complete the payment details.");
      }

      const acceptRes = await fetch(`/api/orders/so/${encodeURIComponent(token)}/accept`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name || order.sales_order_signed_by_name,
          title,
          agreed: order.signed ? true : agreed,
          createAccount: createAccount && !accountExists,
          paymentIntentId,
        }),
      });
      const acceptData = await acceptRes.json();
      if (!acceptData.ok) throw new Error(acceptData.error || "Unable to accept this Sales Order.");

      let nextOrder = acceptData.salesOrder as SalesOrder;
      if (payNow && stripe && elements) {
        const returnUrl = `${window.location.origin}/orders/so/${encodeURIComponent(token)}?payment_return=1`;
        const confirmed = await stripe.confirmPayment({
          elements,
          confirmParams: { return_url: returnUrl },
          redirect: "if_required",
        });
        if (confirmed.error) throw new Error(confirmed.error.message || "Payment could not be completed.");
        const statusRes = await fetch(`/api/orders/so/${encodeURIComponent(token)}/payment-status`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ paymentIntentId: confirmed.paymentIntent?.id || paymentIntentId }),
        });
        const statusData = await statusRes.json();
        if (statusData.ok && statusData.salesOrder) nextOrder = statusData.salesOrder;
      }

      onComplete(nextOrder, {
        accountReady: Boolean(acceptData.accountReady || accountExists),
        magicLinkSent: Boolean(acceptData.magicLinkSent),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to accept this Sales Order.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-5 print:hidden" noValidate>
      {!order.signed && (
        <section className="space-y-3 rounded-xl border border-green-100 p-4">
          <h2 className="text-lg font-black text-green-950">Electronic Signature &amp; Acceptance</h2>
          <input
            id="sales-order-signer-name"
            className={fieldControlClass("w-full rounded-lg border border-green-200 px-3 py-2", issues.some((issue) => issue.id === "name"))}
            placeholder="Signer full name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setIssues((prev) => prev.filter((issue) => issue.id !== "name"));
            }}
            required
          />
          <FieldError message={issues.find((issue) => issue.id === "name")?.message} />
          <input
            className="w-full rounded-lg border border-green-200 px-3 py-2"
            placeholder="Signer title (optional)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <label className="flex items-start gap-2 text-sm leading-relaxed">
            <input
              id="sales-order-agreed"
              className="mt-1"
              type="checkbox"
              checked={agreed}
              onChange={(e) => {
                setAgreed(e.target.checked);
                setIssues((prev) => prev.filter((issue) => issue.id !== "agreed"));
              }}
              required
            />
            <span>
              I accept Sales Order {order.sales_order_number} and the Bandit Wire LLC Commercial Terms &amp; Conditions. I
              represent that I am authorized to bind the Buyer named above, agree to the{" "}
              <a
                href={COMMERCIAL_TERMS_PATH}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-green-800 underline"
                onClick={(event) => event.stopPropagation()}
              >
                Commercial Terms &amp; Conditions
              </a>{" "}
              (including the full Terms &amp; Conditions at{" "}
              <a
                href={COMMERCIAL_TERMS_PATH}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-green-800 underline"
                onClick={(event) => event.stopPropagation()}
              >
                banditwire.com/terms
              </a>
              ), authorize payment per the stated terms, and consent to execute this Sales Order electronically under the
              ESIGN Act and UETA.
            </span>
          </label>
          <FieldError message={issues.find((issue) => issue.id === "agreed")?.message} />
        </section>
      )}

      {order.payment_required && !order.paid && !order.payment_processing && (
        <section className="space-y-3 rounded-xl border border-green-100 p-4">
          <h2 className="text-lg font-black text-green-950">Payment Method</h2>
          {payNow ? (
            <>
              <p className="text-sm text-slate-600">Pay securely by ACH Direct Debit or card. Payment details stay with Stripe.</p>
              <PaymentElement options={{ layout: "tabs" }} />
            </>
          ) : (
            <p className="text-sm text-slate-600">
              Card and ACH checkout will be available here when Stripe is configured. You can still accept this Sales Order now, and Bandit Wire will send a payment link next.
            </p>
          )}
        </section>
      )}

      {!accountExists && order.email && (
        <label className="flex items-start gap-2 rounded-xl border border-green-100 p-4 text-sm leading-relaxed">
          <input className="mt-1" type="checkbox" checked={createAccount} onChange={(e) => setCreateAccount(e.target.checked)} />
          <span>
            Create my Bandit Wire account for {order.email} so I can track shipments and reorder in one click
          </span>
        </label>
      )}

      {accountExists && order.email && (
        <p className="rounded-xl border border-green-100 bg-green-50 px-4 py-3 text-sm text-green-900">
          Your Bandit Wire account for {order.email} is already set up. This order will appear in My Wire Orders after you sign in.
        </p>
      )}

      {issues.length ? <FormErrorSummary issues={issues} /> : null}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button disabled={busy} className="w-full rounded-lg bg-green-800 px-4 py-3 text-sm font-semibold text-[#FFFFFF] disabled:opacity-50 sm:w-auto">
        {busy ? "Submitting…" : buttonLabel}
      </button>
    </form>
  );
}

function StripeAcceptAndPayForm(props: Omit<Parameters<typeof AcceptAndPayForm>[0], "stripe" | "elements">) {
  const stripe = useStripe();
  const elements = useElements();
  return <AcceptAndPayForm {...props} stripe={stripe} elements={elements} />;
}

export default function SalesOrderClient({ token }: { token: string }) {
  const [order, setOrder] = useState<SalesOrder | null>(null);
  const [error, setError] = useState("");
  const [accountExists, setAccountExists] = useState(false);
  const [embeddedPaymentAvailable, setEmbeddedPaymentAvailable] = useState(false);
  const [publishableKey, setPublishableKey] = useState<string | null>(null);
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [paymentIntentId, setPaymentIntentId] = useState<string | null>(null);
  const [accountReady, setAccountReady] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);

  const stripePromise = useMemo(() => (publishableKey ? loadStripe(publishableKey) : null), [publishableKey]);

  useEffect(() => {
    let cancelled = false;
    async function loadOrder() {
      const res = await fetch(`/api/orders/so/${encodeURIComponent(token)}`);
      const data = await res.json();
      if (!data.ok) {
        setError(data.error || "Sales Order not found.");
        return null;
      }
      setOrder(data.salesOrder);
      setAccountExists(Boolean(data.accountExists));
      setEmbeddedPaymentAvailable(Boolean(data.embeddedPaymentAvailable));
      setPublishableKey(data.stripePublishableKey || null);
      return data.salesOrder as SalesOrder;
    }
    void (async () => {
      try {
        const salesOrder = await loadOrder();
        if (cancelled || !salesOrder) return;

        const params = new URLSearchParams(window.location.search);
        const returnedIntent = params.get("payment_intent");
        if (returnedIntent) {
          const statusRes = await fetch(`/api/orders/so/${encodeURIComponent(token)}/payment-status`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ paymentIntentId: returnedIntent }),
          });
          const statusData = await statusRes.json();
          if (!cancelled && statusData.ok && statusData.salesOrder) setOrder(statusData.salesOrder);
        }

        if (salesOrder.payment_required && !salesOrder.paid && !salesOrder.payment_processing) {
          const piRes = await fetch(`/api/orders/so/${encodeURIComponent(token)}/payment-intent`, { method: "POST" });
          const piData = await piRes.json();
          if (cancelled) return;
          if (piData.ok) {
            setEmbeddedPaymentAvailable(Boolean(piData.embeddedPaymentAvailable));
            setClientSecret(piData.clientSecret || null);
            setPaymentIntentId(piData.paymentIntentId || null);
            if (piData.publishableKey) setPublishableKey(piData.publishableKey);
            if (piData.salesOrder) setOrder(piData.salesOrder);
          }
        }
      } catch {
        if (!cancelled) setError("Unable to load this Sales Order.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  if (error && !order) {
    return <div className="container-site py-16 text-center text-gray-400">{error}</div>;
  }
  if (!order) {
    return <div className="container-site py-16 text-center text-gray-400">Loading Sales Order…</div>;
  }

  const signedAt = order.sales_order_signed_at ? formatSignedTimestamp(order.sales_order_signed_at) : null;
  const showCheckout = !order.signed || (order.payment_required && !order.paid && !order.payment_processing);
  const checkoutProps = {
    token,
    order,
    accountExists,
    embeddedPaymentAvailable: embeddedPaymentAvailable && Boolean(clientSecret),
    paymentIntentId,
    onComplete: (next: SalesOrder, extras: { accountReady: boolean; magicLinkSent: boolean }) => {
      setOrder(next);
      setAccountReady(extras.accountReady);
      setMagicLinkSent(extras.magicLinkSent);
    },
  };

  return (
    <div className="bg-[#F4FBF6] py-12 text-slate-900 print:bg-white print:py-0">
      <div className="container-site max-w-3xl">
        <div className="rounded-2xl border border-green-100 bg-white p-6 shadow-sm print:border-0 print:p-0 print:shadow-none sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <img
                src={SALES_ORDER_LOGO_SRC}
                alt={SALES_ORDER_LOGO_ALT}
                width={56}
                height={56}
                className="h-14 w-14 rounded-full print:h-12 print:w-12"
              />
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">Bandit Wire LLC</p>
                <h1 className="mt-1 text-3xl font-black text-green-950">Sales Order {order.sales_order_number}</h1>
                <p className="mt-2 text-sm text-slate-600">Nationwide delivery · orders@banditwire.com</p>
              </div>
            </div>
            <a
              href={`/api/orders/so/${encodeURIComponent(token)}/pdf`}
              className="rounded-lg border border-green-200 px-3 py-2 text-sm font-semibold text-green-900 print:hidden"
            >
              Print / PDF
            </a>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-green-700">Customer</p>
              <p className="mt-1 font-semibold">{order.company}</p>
              <p>{order.customer_name}</p>
              <p>{order.email}</p>
              {order.phone && <p>{order.phone}</p>}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-green-700">Delivery</p>
              <p className="mt-1">{order.delivery_address}</p>
              <p>{[order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", ")}</p>
              <p>{order.receiving_label}</p>
            </div>
          </div>

          {order.tax_exempt_note && (
            <p className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-900">{order.tax_exempt_note}</p>
          )}

          <table className="mt-6 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-green-100 text-xs uppercase tracking-wide text-green-800">
                <th className="py-2">Wire</th>
                <th className="py-2">Qty</th>
              </tr>
            </thead>
            <tbody>
              {order.items.map((item) => (
                <tr key={`${item.product_id}-${item.quantity}`} className="border-b border-green-50">
                  <td className="py-3">
                    <div className="font-semibold">{item.product_name}</div>
                    <div className="text-xs text-slate-500">
                      {[item.product_id, item.gauge ? `${item.gauge} ga` : null, item.length_ft ? `${item.length_ft} ft` : null, item.package_label]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                  </td>
                  <td className="py-3">{item.quantity}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="mt-6 rounded-xl bg-green-50 p-4">
            <p className="text-sm text-slate-600">Delivered total</p>
            <p className="text-3xl font-black text-green-950">
              {order.customer_delivered_total_cents != null ? formatUsdFromCents(order.customer_delivered_total_cents) : "Pending"}
            </p>
            <p className="mt-1 text-sm text-slate-600">Terms: {order.payment_terms}</p>
          </div>

          <section className="mt-6 rounded-xl border border-green-100 p-4">
            <h2 className="text-lg font-black text-green-950">Commercial Terms &amp; Conditions</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
              {SALES_ORDER_TERMS_SUMMARY.map((paragraph) => (
                <li key={paragraph}>{paragraph}</li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-slate-700">
              This Sales Order incorporates the full Bandit Wire LLC Commercial Terms &amp; Conditions of Sale at{" "}
              <a
                href={COMMERCIAL_TERMS_PATH}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-green-800 underline"
              >
                {COMMERCIAL_TERMS_URL}
              </a>
              .
            </p>
          </section>

          {order.signed ? (
            <div className="mt-6 rounded-xl border border-green-200 p-4">
              <p className="font-semibold text-green-950">Electronic signature audit record</p>
              <p className="mt-2 text-sm text-slate-700">Signer name: {order.sales_order_signed_by_name}</p>
              {order.sales_order_signed_by_title ? (
                <p className="text-sm text-slate-700">Signer title: {order.sales_order_signed_by_title}</p>
              ) : null}
              {signedAt && (
                <>
                  <p className="text-sm text-slate-600">Signed: {signedAt.central}</p>
                  <p className="text-sm text-slate-600">Signed: {signedAt.utc}</p>
                </>
              )}
              <p className="text-sm text-slate-600">Signer IP: {order.sales_order_signature_ip || "not captured"}</p>
              <p className="mt-3 text-sm font-semibold text-green-800">Payment confirmation: {paymentConfirmationCopy(order)}</p>
              {(accountReady || accountExists) && (
                <p className="mt-2 text-sm text-slate-700">
                  Account ready.{" "}
                  <a href="/account/orders" className="font-semibold text-green-800 underline">
                    Open My Wire Orders
                  </a>
                  {magicLinkSent ? " · Check your email for a 1-click sign-in link." : "."}
                </p>
              )}
              {order.paid || order.payment_processing || !order.payment_required ? null : order.stripe_invoice_url ? (
                <a href={order.stripe_invoice_url} className="mt-3 inline-flex rounded-lg bg-green-800 px-4 py-2 text-sm font-semibold text-[#FFFFFF] print:hidden">
                  Pay by card or ACH
                </a>
              ) : !embeddedPaymentAvailable ? (
                <p className="mt-3 text-sm text-slate-600">Bandit Wire will send a card / ACH payment link next.</p>
              ) : null}
              <a
                href={`/api/orders/so/${encodeURIComponent(token)}/pdf`}
                className="mt-3 inline-flex rounded-lg border border-green-200 px-3 py-2 text-sm font-semibold text-green-900 print:hidden"
              >
                Print / PDF
              </a>
            </div>
          ) : null}

          {showCheckout ? (
            clientSecret && stripePromise ? (
              <Elements stripe={stripePromise as Promise<Stripe | null>} options={{ clientSecret, appearance: { theme: "stripe" } }}>
                <StripeAcceptAndPayForm {...checkoutProps} />
              </Elements>
            ) : (
              <AcceptAndPayForm {...checkoutProps} />
            )
          ) : null}
          {error && order ? <p className="mt-3 text-sm text-red-600 print:hidden">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
