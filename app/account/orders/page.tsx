"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Order = {
  id: string;
  created_at: string;
  status?: string;
  wire_order_items?: { product_id: string; quantity: number; product_name?: string }[];
};

export default function AccountOrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/wire-quotes")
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

  return (
    <div className="bg-[#0A0A0A] py-16">
      <div className="container-site max-w-3xl">
        <div className="badge-green mb-4">Account</div>
        <h1 className="text-4xl font-black text-white mb-4">My Wire Orders</h1>
        {error && (
          <div className="card-dark mb-6">
            <p className="text-sm text-gray-400 mb-4">{error} Guest reorders still work from Quick Reorder on this device.</p>
            <Link href="/reorder" className="btn-primary text-sm">Open Quick Reorder</Link>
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
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
