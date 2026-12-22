"use client";

import { useMemo, useState } from "react";
import type { VendorTrackingPublicView } from "@/lib/vendor-tracking-link";

export default function VendorTrackingClient({
  token,
  initialTracking,
}: {
  token: string;
  initialTracking: VendorTrackingPublicView | null;
}) {
  const [tracking, setTracking] = useState<VendorTrackingPublicView | null>(initialTracking);
  const [carrier, setCarrier] = useState(initialTracking?.submitted?.carrier_name || "");
  const [pro, setPro] = useState(initialTracking?.submitted?.pro_bol_number || "");
  const [trackingUrl, setTrackingUrl] = useState(initialTracking?.submitted?.tracking_url || "");
  const [shipDate, setShipDate] = useState(initialTracking?.submitted?.ship_date || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialTracking ? "" : "This tracking link is invalid or has expired.");
  const [saved, setSaved] = useState(false);

  const canSubmit = useMemo(() => Boolean(tracking?.open && carrier.trim() && pro.trim()), [tracking?.open, carrier, pro]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!tracking?.open) return;
    setBusy(true);
    setError("");
    setSaved(false);
    const res = await fetch(`/api/vendor-tracking/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        carrier_name: carrier,
        pro_bol_number: pro,
        tracking_url: trackingUrl,
        ship_date: shipDate,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to submit tracking.");
      if (data.tracking) setTracking(data.tracking);
      return;
    }
    setTracking(data.tracking);
    setSaved(true);
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <img src="/bandit-circle.png" alt="Bandit Wire" width={40} height={40} className="h-10 w-10 rounded-full" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Bandit Wire</p>
            <h1 className="text-xl font-black">Submit shipment tracking</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 pb-16">
        {!tracking ? (
          <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          </section>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <p className="text-sm text-[var(--text-secondary)]">
                {[tracking.po_number, tracking.sales_order_number].filter(Boolean).join(" · ") || "Bandit Wire order"}
              </p>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Destination: {tracking.destination || "See PO"} · {tracking.receiving_label}
              </p>
              <ul className="mt-3 space-y-1 text-sm">
                {tracking.items.map((item) => (
                  <li key={`${item.sku}-${item.quantity}`}>
                    {item.quantity} × {item.name} ({item.sku})
                  </li>
                ))}
              </ul>
            </section>

            {tracking.closed_message ? (
              <p className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] px-4 py-3 text-sm text-[var(--text-secondary)]">
                {tracking.closed_message}
              </p>
            ) : (
              <section className="space-y-3 rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
                <label className="block text-sm">
                  Carrier name
                  <input className="input-field mt-1" value={carrier} onChange={(e) => setCarrier(e.target.value)} required />
                </label>
                <label className="block text-sm">
                  PRO / tracking number
                  <input className="input-field mt-1" value={pro} onChange={(e) => setPro(e.target.value)} required />
                </label>
                <label className="block text-sm">
                  Tracking URL (optional)
                  <input className="input-field mt-1" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} placeholder="https://" />
                </label>
                <label className="block text-sm">
                  Ship date
                  <input className="input-field mt-1" type="date" value={shipDate} onChange={(e) => setShipDate(e.target.value)} />
                </label>
              </section>
            )}

            {error && <p className="text-sm text-red-500">{error}</p>}
            {saved && <p className="text-sm font-semibold text-[var(--green-accent)]">Tracking submitted. Thank you.</p>}
            {tracking.open ? (
              <button disabled={busy || !canSubmit} className="rounded-lg bg-[#39FF14] px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">
                {busy ? "Submitting…" : "Submit tracking"}
              </button>
            ) : null}
          </form>
        )}
      </main>
    </div>
  );
}
