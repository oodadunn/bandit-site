"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import CreateAccountCard from "@/components/CreateAccountCard";
import { accountAuthHeaders, readAccountSession } from "@/lib/account-session";
import { writeLastOrder } from "@/lib/last-order";

type Order = {
  id: string;
  created_at: string;
  status?: string;
  customer_name?: string | null;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  delivery_address?: string | null;
  delivery_city?: string | null;
  delivery_state?: string | null;
  delivery_zip?: string | null;
  receiving_access?: string | null;
  wire_order_items?: { product_id: string; quantity: number; product_name?: string }[];
};

export default function AccountOrdersPage() {
  const router = useRouter();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");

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
                onSubmit={(event) => {
                  event.preventDefault();
                  const form = new FormData(event.currentTarget);
                  setEmail(String(form.get("email") || "").trim());
                }}
              >
                <h2 className="text-xl font-bold text-white">Create your Bandit Wire account</h2>
                <p className="text-sm text-gray-400">
                  Track this quote and past orders, securely save Card/ACH payment info, and set up recurring auto-deliveries.
                </p>
                <label className="text-sm">
                  <span className="input-label">Email</span>
                  <input name="email" type="email" required className="input-field" placeholder="you@company.com" />
                </label>
                <button type="submit" className="btn-primary">Continue to sign-in link</button>
              </form>
            )}
          </div>
        )}
        <div className="space-y-3">
          {(orders ?? []).map((order) => (
            <div key={order.id} className="card-dark">
              <div className="text-xs text-gray-500 mb-1">{new Date(order.created_at).toLocaleString()}</div>
              <div className="text-white font-mono text-sm mb-2">{order.id}</div>
              <ul className="text-sm text-gray-400">
                {(order.wire_order_items ?? []).map((item, i) => (
                  <li key={i}>{item.quantity} × {item.product_id}</li>
                ))}
              </ul>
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
