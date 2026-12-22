"use client";

import { useEffect, useState } from "react";
import { formatUsdFromCents } from "@/lib/pricing";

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
  stripe_invoice_url: string | null;
  paid: boolean;
  items: Array<{
    product_id: string;
    product_name: string;
    gauge: string | null;
    length_ft: number | null;
    package_label: string | null;
    quantity: number;
  }>;
};

export default function SalesOrderClient({ token }: { token: string }) {
  const [order, setOrder] = useState<SalesOrder | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch(`/api/orders/so/${encodeURIComponent(token)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.ok) setError(data.error || "Sales Order not found.");
        else setOrder(data.salesOrder);
      })
      .catch(() => setError("Unable to load this Sales Order."));
  }, [token]);

  async function sign(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch(`/api/orders/so/${encodeURIComponent(token)}/sign`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, title, agreed }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to sign.");
      return;
    }
    setOrder(data.salesOrder);
  }

  if (error && !order) {
    return <div className="container-site py-16 text-center text-gray-400">{error}</div>;
  }
  if (!order) {
    return <div className="container-site py-16 text-center text-gray-400">Loading Sales Order…</div>;
  }

  return (
    <div className="bg-[#F4FBF6] py-12 text-slate-900 print:bg-white print:py-0">
      <div className="container-site max-w-3xl">
        <div className="rounded-2xl border border-green-100 bg-white p-8 shadow-sm print:border-0 print:shadow-none">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">Bandit Wire LLC</p>
              <h1 className="mt-1 text-3xl font-black text-green-950">Sales Order {order.sales_order_number}</h1>
              <p className="mt-2 text-sm text-slate-600">Nationwide delivery · orders@banditwire.com</p>
            </div>
            <a href={`/api/orders/so/${encodeURIComponent(token)}/pdf`} className="rounded-lg border border-green-200 px-3 py-2 text-sm font-semibold text-green-900 print:hidden">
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

          {order.signed ? (
            <div className="mt-6 rounded-xl border border-green-200 p-4">
              <p className="font-semibold text-green-950">Accepted by {order.sales_order_signed_by_name}, {order.sales_order_signed_by_title}</p>
              {order.sales_order_signed_at && <p className="text-sm text-slate-600">{new Date(order.sales_order_signed_at).toLocaleString()}</p>}
              {order.paid ? (
                <p className="mt-3 text-sm font-semibold text-green-800">Payment received. Thank you.</p>
              ) : order.stripe_invoice_url ? (
                <a href={order.stripe_invoice_url} className="mt-3 inline-flex rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white">
                  Pay by card or ACH
                </a>
              ) : (
                <p className="mt-3 text-sm text-slate-600">Bandit Wire will send a card / ACH payment link next.</p>
              )}
            </div>
          ) : (
            <form onSubmit={sign} className="mt-6 space-y-3 print:hidden">
              <h2 className="text-lg font-black text-green-950">E-sign this Sales Order</h2>
              <input className="w-full rounded-lg border border-green-200 px-3 py-2" placeholder="Signer full name" value={name} onChange={(e) => setName(e.target.value)} required />
              <input className="w-full rounded-lg border border-green-200 px-3 py-2" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} required />
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} required />
                <span>I agree & authorize this Sales Order</span>
              </label>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button disabled={busy} className="rounded-lg bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                {busy ? "Submitting…" : "Submit signature"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
