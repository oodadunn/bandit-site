"use client";

import { useState } from "react";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";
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
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  function trackingIssues(): FieldIssue[] {
    const next: FieldIssue[] = [];
    if (!carrier.trim()) {
      next.push({ id: "carrier", message: "Enter the carrier name", targetId: "vendor-tracking-carrier" });
    }
    if (!pro.trim()) {
      next.push({ id: "pro", message: "Enter the PRO / tracking number", targetId: "vendor-tracking-pro" });
    }
    if (trackingUrl.trim() && !/^https?:\/\//i.test(trackingUrl.trim())) {
      next.push({
        id: "tracking_url",
        message: "Tracking URL must start with http:// or https://",
        targetId: "vendor-tracking-url",
      });
    }
    return next;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!tracking?.open) return;
    const nextIssues = trackingIssues();
    if (nextIssues.length) {
      setIssues(nextIssues);
      setError("");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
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
          <form onSubmit={onSubmit} className="space-y-4" noValidate>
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
                <label className="block text-sm" htmlFor="vendor-tracking-carrier">
                  Carrier name
                  <input
                    id="vendor-tracking-carrier"
                    className={fieldControlClass("input-field mt-1", issues.some((issue) => issue.id === "carrier"))}
                    value={carrier}
                    onChange={(e) => {
                      setCarrier(e.target.value);
                      setIssues((prev) => prev.filter((issue) => issue.id !== "carrier"));
                    }}
                    required
                    aria-invalid={issues.some((issue) => issue.id === "carrier")}
                  />
                  <FieldError message={issues.find((issue) => issue.id === "carrier")?.message} />
                </label>
                <label className="block text-sm" htmlFor="vendor-tracking-pro">
                  PRO / tracking number
                  <input
                    id="vendor-tracking-pro"
                    className={fieldControlClass("input-field mt-1", issues.some((issue) => issue.id === "pro"))}
                    value={pro}
                    onChange={(e) => {
                      setPro(e.target.value);
                      setIssues((prev) => prev.filter((issue) => issue.id !== "pro"));
                    }}
                    required
                    aria-invalid={issues.some((issue) => issue.id === "pro")}
                  />
                  <FieldError message={issues.find((issue) => issue.id === "pro")?.message} />
                </label>
                <label className="block text-sm" htmlFor="vendor-tracking-url">
                  Tracking URL (optional)
                  <input
                    id="vendor-tracking-url"
                    className={fieldControlClass("input-field mt-1", issues.some((issue) => issue.id === "tracking_url"))}
                    value={trackingUrl}
                    onChange={(e) => {
                      setTrackingUrl(e.target.value);
                      setIssues((prev) => prev.filter((issue) => issue.id !== "tracking_url"));
                    }}
                    placeholder="https://"
                    aria-invalid={issues.some((issue) => issue.id === "tracking_url")}
                  />
                  <FieldError message={issues.find((issue) => issue.id === "tracking_url")?.message} />
                </label>
                <label className="block text-sm">
                  Ship date
                  <input className="input-field mt-1" type="date" value={shipDate} onChange={(e) => setShipDate(e.target.value)} />
                </label>
              </section>
            )}

            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            {error && <p className="text-sm text-red-500">{error}</p>}
            {saved && <p className="text-sm font-semibold text-[var(--green-accent)]">Tracking submitted. Thank you.</p>}
            {tracking.open ? (
              <button type="submit" disabled={busy} className="rounded-lg bg-[#39FF14] px-4 py-2 text-sm font-semibold text-black disabled:opacity-50">
                {busy ? "Submitting…" : "Submit tracking"}
              </button>
            ) : null}
          </form>
        )}
      </main>
    </div>
  );
}
