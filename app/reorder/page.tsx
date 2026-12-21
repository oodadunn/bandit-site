"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import WireQuoteBuilder from "@/components/WireQuoteBuilder";
import ImageSlot from "@/components/ImageSlot";
import { AUTO_DELIVERY_COPY } from "@/lib/auto-delivery";
import { isDirectCheckoutEnabled } from "@/lib/direct-checkout";

type Saved = {
  lines: { sku: string; quantity: number }[];
  fulfillment?: string;
  cadence?: string;
  savedAt?: string;
};

export default function ReorderPage() {
  const [saved, setSaved] = useState<Saved | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("bandit-wire-last-order");
      if (raw) setSaved(JSON.parse(raw) as Saved);
    } catch {
      setSaved(null);
    }
  }, []);

  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <div className="container-site">
        <div className="badge-green mb-4">Existing customers</div>
        <h1 className="font-display text-3xl sm:text-4xl text-[var(--text-primary)] mb-3">Quick Reorder & Auto-Delivery</h1>
        <div className="grid lg:grid-cols-2 gap-8 items-center mb-8 min-w-0">
          <p className="text-[var(--text-secondary)]">
            Repeat a previous wire request or set recurring delivery. {AUTO_DELIVERY_COPY.reminder}
          </p>
          <ImageSlot slot="pallet-freight" sizes="(min-width: 1024px) 46vw, 90vw" />
        </div>

        <div className="grid lg:grid-cols-3 gap-4 mb-10">
          <div className="card-dark">
            <h2 className="text-white font-bold mb-2">Last request on this device</h2>
            {saved?.lines?.length ? (
              <ul className="text-sm text-gray-400 space-y-1 mb-4">
                {saved.lines.map((l) => (
                  <li key={l.sku}>{l.quantity} × {l.sku}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500 mb-4">No saved request on this browser yet.</p>
            )}
            <Link href={saved?.lines?.[0] ? `/wire/order?sku=${saved.lines[0].sku}` : "/wire/order"} className="btn-ghost-green text-sm">
              Reload catalog
            </Link>
          </div>
          <div className="card-dark">
            <h2 className="text-white font-bold mb-2">Account order history</h2>
            <p className="text-sm text-gray-400 mb-4">Signed-in customers can review prior wire requests.</p>
            <Link href="/account/orders" className="btn-secondary text-sm">View orders</Link>
          </div>
          <div className="card-dark">
            <h2 className="text-white font-bold mb-2">Need a new size?</h2>
            <p className="text-sm text-gray-400 mb-4">Match 60×30 or 72×30 balers, or shop stump wire.</p>
            <Link href="/wire/by-baler" className="btn-secondary text-sm">Wire by baler size</Link>
          </div>
        </div>

        <h2 className="text-2xl font-black text-white mb-4">
          {isDirectCheckoutEnabled() ? "Checkout or request a quote" : "Request a delivered quote"}
        </h2>
        <WireQuoteBuilder initialSku={saved?.lines?.[0]?.sku} />
      </div>
    </div>
  );
}
