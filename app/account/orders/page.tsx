"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CreateAccountCard from "@/components/CreateAccountCard";
import { accountAuthHeaders, readAccountSession } from "@/lib/account-session";
import { writeLastOrder } from "@/lib/last-order";
import { publicBanditSku } from "@/lib/bandit-sku";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, isValidEmail, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

type Order = {
  id: string;
  created_at: string;
  status?: string;
  ops_status?: string | null;
  sales_order_number?: string | null;
  customer_name?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  delivery_address?: string | null;
  delivery_city?: string | null;
  delivery_state?: string | null;
  delivery_zip?: string | null;
  receiving_access?: string | null;
  carrier_name?: string | null;
  pro_bol_number?: string | null;
  tracking_url?: string | null;
  pickup_date?: string | null;
  estimated_delivery_date?: string | null;
  delivered_at?: string | null;
  shipped_notified_at?: string | null;
  sales_order_signed_at?: string | null;
  paid_at?: string | null;
  wire_order_items?: { product_id: string; quantity: number; product_name?: string }[];
};

function timelineSteps(order: Order): Array<{ label: string; done: boolean; detail?: string | null }> {
  const shipped = Boolean(order.carrier_name || order.pro_bol_number || order.ops_status === "in_transit" || order.shipped_notified_at);
  return [
    { label: "Quote requested", done: true, detail: new Date(order.created_at).toLocaleDateString() },
    { label: "Sales Order signed", done: Boolean(order.sales_order_signed_at) },
    { label: "Paid", done: Boolean(order.paid_at || order.ops_status === "paid" || shipped || order.delivered_at) },
    {
      label: "Shipped",
      done: shipped,
      detail: [order.carrier_name, order.pro_bol_number, order.pickup_date].filter(Boolean).join(" · ") || null,
    },
    { label: "Delivered", done: Boolean(order.delivered_at || order.ops_status === "delivered"), detail: order.delivered_at ? order.delivered_at.slice(0, 10) : null },
  ];
}

export default function AccountOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [accountIssues, setAccountIssues] = useState<FieldIssue[]>([]);

  useEffect(() => {
    const session = readAccountSession();
    setEmail(session?.email || "");
    if (!session?.access_token) {
      setError("Sign in required.");
      setOrders([]);
      return;
    }
    fetch("/api/account/link-orders", { method: "POST", headers: accountAuthHeaders() }).catch(() => undefined);
    fetch("/api/wire-quotes", { headers: accountAuthHeaders() })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Sign in required.");
        setOrders(data.orders ?? []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Sign in required.");
        setOrders([]);
      });
  }, []);

  function reorder(order: Order) {
    writeLastOrder({
      lines: (order.wire_order_items ?? []).map((item) => ({
        sku: item.product_id,
        quantity: item.quantity,
      })),
      customer_name: order.customer_name || "",
      company: order.company || "",
      email: order.email || email,
      phone: order.phone || "",
      delivery_address: order.delivery_address || "",
      delivery_city: order.delivery_city || "",
      delivery_state: order.delivery_state || "",
      delivery_zip: order.delivery_zip || "",
      receiving: order.receiving_access || undefined,
    });
    router.push("/reorder");
  }

  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-3xl">
        <div className="badge-green mb-4">Account</div>
        <h1 className="text-4xl font-black text-white mb-4">My Wire Orders</h1>
        {error && (
          <div className="mb-6 space-y-4">
            <div className="card-dark">
              <p className="text-sm text-gray-400 mb-4">{error} Guest reorders still work from Quick Reorder on this device.</p>
              <Link href="/reorder" className="btn-primary text-sm">Open Quick Reorder</Link>
            </div>
            {email ? (
              <CreateAccountCard email={email} />
            ) : (
              <form
                className="card-dark space-y-3"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  const nextEmail = String(form.get("email") || "").trim();
                  if (!isValidEmail(nextEmail)) {
                    const nextIssues = [{ id: "email", message: "Enter a valid email", targetId: "account-orders-email" }];
                    setAccountIssues(nextIssues);
                    scrollToFieldIssue(nextIssues[0]);
                    return;
                  }
                  setAccountIssues([]);
                  setEmail(nextEmail);
                }}
              >
                <h2 className="text-xl font-bold text-white">Create your Bandit Wire account</h2>
                <p className="text-sm text-gray-400">
                  Track this quote and past orders, securely save Card/ACH payment info, and set up recurring auto-deliveries.
                </p>
                <label className="text-sm" htmlFor="account-orders-email">
                  <span className="input-label">Email</span>
                  <input
                    id="account-orders-email"
                    name="email"
                    type="email"
                    required
                    className={fieldControlClass("input-field", accountIssues.length > 0)}
                    placeholder="you@company.com"
                    onChange={() => setAccountIssues([])}
                  />
                  <FieldError message={accountIssues[0]?.message} />
                </label>
                {accountIssues.length ? <FormErrorSummary issues={accountIssues} /> : null}
                <button type="submit" className="btn-primary">Continue to sign-in link</button>
              </form>
            )}
          </div>
        )}
        <div className="space-y-3">
          {(orders ?? []).map((order) => (
            <div key={order.id} className="card-dark">
              <div className="text-xs text-gray-500 mb-1">{new Date(order.created_at).toLocaleString()}</div>
              <div className="text-white font-mono text-sm mb-2">{order.sales_order_number || order.id}</div>
              <ul className="text-sm text-gray-400">
                {(order.wire_order_items ?? []).map((item, i) => (
                  <li key={i}>{item.quantity} × {item.product_name || publicBanditSku(item.product_id) || item.product_id}</li>
                ))}
              </ul>
              {(order.carrier_name || order.pro_bol_number) && (
                <div className="mt-3 rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300">
                  <p className="font-semibold text-white">Shipment</p>
                  {order.carrier_name ? <p>Carrier: {order.carrier_name}</p> : null}
                  {order.pro_bol_number ? <p>PRO / tracking: {order.pro_bol_number}</p> : null}
                  {order.tracking_url ? (
                    <a href={order.tracking_url} target="_blank" rel="noreferrer" className="font-semibold text-[#39FF14] underline">
                      Track this shipment
                    </a>
                  ) : null}
                </div>
              )}
              <ol className="mt-3 space-y-1 text-xs text-gray-400">
                {timelineSteps(order).map((step) => (
                  <li key={step.label} className={step.done ? "text-[#39FF14]" : ""}>
                    {step.done ? "●" : "○"} {step.label}
                    {step.detail ? ` · ${step.detail}` : ""}
                  </li>
                ))}
              </ol>
              {(order.delivery_address || order.delivery_zip) && (
                <p className="text-xs text-gray-500 mt-2">
                  {[order.delivery_address, order.delivery_city, order.delivery_state, order.delivery_zip]
                    .filter(Boolean)
                    .join(", ")}
                </p>
              )}
              <button type="button" className="btn-secondary text-sm mt-3" onClick={() => reorder(order)}>
                Reorder with saved address
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
