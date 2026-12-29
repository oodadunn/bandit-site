"use client";

import { useMemo, useState } from "react";
import type { VendorRfqPublicView } from "@/lib/one-off-rfq";
import { lineLandedCost, money, parseNum } from "@/lib/rfq-pallet";

type LineDraft = VendorRfqPublicView["lines"][number];

const inputClass = "w-full min-w-[5.5rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900";

export default function VendorOneOffRfqClient({
  token,
  initialRfq,
}: {
  token: string;
  initialRfq: VendorRfqPublicView | null;
}) {
  const [rfq, setRfq] = useState<VendorRfqPublicView | null>(initialRfq);
  const [lines, setLines] = useState<LineDraft[]>(initialRfq?.lines ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialRfq ? "" : "This quote link is invalid or has expired.");
  const [saved, setSaved] = useState(initialRfq?.status === "submitted");

  const totals = useMemo(() => {
    return lines.reduce(
      (acc, line) => {
        const landed = lineLandedCost(line.billing_units, parseNum(line.unit_price, 0), parseNum(line.freight_usd, 0));
        return {
          material: acc.material + landed.material,
          freight: acc.freight + landed.freight,
          landed: acc.landed + landed.landed,
        };
      },
      { material: 0, freight: 0, landed: 0 }
    );
  }, [lines]);

  function updateLine(id: string, patch: Partial<LineDraft>) {
    setLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!rfq) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/rfq/vendor/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lines: lines.map((line) => ({
          id: line.id,
          unit_price: line.unit_price,
          ship_from_zip: line.ship_from_zip,
          freight_usd: line.freight_usd,
          lead_time: line.lead_time,
          notes: line.notes,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to submit this quote.");
      return;
    }
    setRfq(data.rfq);
    setLines(data.rfq.lines);
    setSaved(true);
  }

  if (!rfq) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">Quote link unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto min-h-screen max-w-[96rem] bg-white px-4 py-6 text-slate-900">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{rfq.vendor_name}</p>
        <h1 className="text-2xl font-semibold">Blinded one-off quote</h1>
        <p className="mt-2 text-sm text-slate-600">
          {rfq.rfq_number} · Valid {rfq.valid_days} days · {rfq.receiving}
        </p>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-[1200px] w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              {["#", "Wire Spec", "Volume & Pallet Fill", "Ship-To (City, ST ZIP)", "Price Basis", "Unit Price", "Ship-From ZIP", "Freight ($)", "Lead Time", "Line Landed"].map(
                (col) => (
                  <th key={col} className="px-2 py-2 font-medium">
                    {col}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map((line, idx) => {
              const landed = lineLandedCost(line.billing_units, parseNum(line.unit_price, 0), parseNum(line.freight_usd, 0));
              return (
                <tr key={line.id} className="border-t border-slate-100 align-top">
                  <td className="px-2 py-2">{idx + 1}</td>
                  <td className="px-2 py-2">{line.wire_spec}</td>
                  <td className="px-2 py-2">{line.volume_pallet_fill}</td>
                  <td className="px-2 py-2">{line.ship_to}</td>
                  <td className="px-2 py-2 whitespace-nowrap">{line.price_basis}</td>
                  <td className="px-2 py-2">
                    <input className={inputClass} type="number" step="0.01" value={line.unit_price} onChange={(e) => updateLine(line.id, { unit_price: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={inputClass} value={line.ship_from_zip} placeholder="ZIP" onChange={(e) => updateLine(line.id, { ship_from_zip: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={inputClass} type="number" step="0.01" value={line.freight_usd} placeholder="FOB / $" onChange={(e) => updateLine(line.id, { freight_usd: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={inputClass} value={line.lead_time} placeholder="2-3 days" onChange={(e) => updateLine(line.id, { lead_time: e.target.value })} />
                  </td>
                  <td className="px-2 py-2 font-semibold text-emerald-700">{money(landed.landed)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 px-4 py-3">
          <p className="text-xs text-slate-500">Material Total</p>
          <p className="text-lg font-semibold">{money(totals.material)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 px-4 py-3">
          <p className="text-xs text-slate-500">Freight Total</p>
          <p className="text-lg font-semibold">{money(totals.freight)}</p>
        </div>
        <div className="rounded-lg border border-slate-200 px-4 py-3">
          <p className="text-xs text-slate-500">Landed Total</p>
          <p className="text-lg font-semibold text-emerald-700">{money(totals.landed)}</p>
        </div>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {saved && <p className="mt-3 text-sm text-emerald-700">10-day quote submitted. You can update pricing until the link expires.</p>}

      <button type="submit" disabled={busy} className="mt-5 rounded bg-slate-900 px-4 py-2 text-sm font-semibold disabled:opacity-60" style={{ color: "#ffffff" }}>
        {busy ? "Saving…" : "Submit 10-Day Quote"}
      </button>
    </form>
  );
}
