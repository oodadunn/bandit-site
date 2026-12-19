"use client";

import { useEffect, useState } from "react";

type Summary = {
  subscriptionId: string;
  sku: string | null;
  quantity: string | null;
  cadence: string | null;
  itemsJson: string | null;
  nextChargeAt: string | null;
  amountLabel: string | null;
  status: string;
};

export default function PostponeClient({ token }: { token: string }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<number | null>(null);
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    if (!token) {
      setError("A postpone token is required. Open this page from the postpone link in your reminder email.");
      setLoading(false);
      return;
    }
    fetch(`/api/subscriptions/postpone?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Unable to load this shipment.");
        setSummary(data.subscription as Summary);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load this shipment."))
      .finally(() => setLoading(false));
  }, [token]);

  async function postpone(weeks: 1 | 2 | 4) {
    setSaving(weeks);
    setError("");
    try {
      const res = await fetch("/api/subscriptions/postpone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, weeks }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to postpone this shipment.");
      setSummary(data.subscription as Summary);
      const next = data.subscription?.nextChargeAt
        ? new Date(data.subscription.nextChargeAt).toLocaleString()
        : "the updated date";
      setConfirmation(`Shipment postponed ${weeks} week${weeks === 1 ? "" : "s"}. Next scheduled shipment: ${next}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to postpone this shipment.");
    } finally {
      setSaving(null);
    }
  }

  if (loading) return <p className="text-sm text-gray-400">Loading your upcoming shipment…</p>;

  return (
    <div className="space-y-6">
      {error && <p className="text-sm text-red-400">{error}</p>}
      {summary && (
        <div className="card-dark space-y-2">
          <p className="text-white font-semibold">Upcoming auto-delivery</p>
          {summary.sku && <p className="text-sm text-gray-300">SKU: {summary.sku}{summary.quantity ? ` × ${summary.quantity}` : ""}</p>}
          {summary.itemsJson && <p className="text-xs text-gray-500 break-all">{summary.itemsJson}</p>}
          {summary.cadence && <p className="text-sm text-gray-400">Cadence: {summary.cadence}</p>}
          {summary.amountLabel && <p className="text-sm text-gray-400">Wire total: {summary.amountLabel}</p>}
          {summary.nextChargeAt && (
            <p className="text-sm text-white">Next scheduled charge / ship date: {new Date(summary.nextChargeAt).toLocaleString()}</p>
          )}
          <p className="text-xs text-gray-500">Status: {summary.status}</p>
        </div>
      )}
      {summary && (
        <div className="grid sm:grid-cols-3 gap-3">
          {([1, 2, 4] as const).map((weeks) => (
            <button
              key={weeks}
              type="button"
              disabled={saving != null}
              onClick={() => postpone(weeks)}
              className="btn-primary justify-center disabled:opacity-60"
            >
              {saving === weeks ? "Saving..." : `Postpone ${weeks} week${weeks === 1 ? "" : "s"}`}
            </button>
          ))}
        </div>
      )}
      {confirmation && <p className="text-sm text-[#39FF14]">{confirmation}</p>}
    </div>
  );
}
