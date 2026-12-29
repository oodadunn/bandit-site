"use client";

import { useMemo, useState } from "react";
import type { BuyerRfqPublicView } from "@/lib/one-off-rfq";
import {
  defaultLineForType,
  getLineSpecs,
  RFQ_CADENCES,
  RFQ_FINISHES,
  RFQ_GAUGES,
  RFQ_SIZE_OPTIONS,
  RFQ_UNIT_OPTIONS,
  RFQ_WIRE_TYPES,
  type RfqWireType,
} from "@/lib/rfq-pallet";

type LineDraft = {
  id: string;
  wire_type: string;
  gauge: string;
  finish: string;
  size_spec: string;
  unit: string;
  qty: string;
  dest_zip: string;
  dest_city: string;
  cadence: string;
};

function emptyLine(): LineDraft {
  const defaults = defaultLineForType("Single-Loop Ties");
  return {
    id: `new-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    wire_type: defaults.wireType,
    gauge: defaults.gauge,
    finish: defaults.finish,
    size_spec: defaults.sizeSpec,
    unit: defaults.unit,
    qty: "25",
    dest_zip: "",
    dest_city: "",
    cadence: "One-Time",
  };
}

function fromView(rfq: BuyerRfqPublicView | null): LineDraft[] {
  if (!rfq?.lines.length) return [emptyLine()];
  return rfq.lines.map((line) => ({
    id: line.id,
    wire_type: line.wire_type,
    gauge: line.gauge,
    finish: line.finish,
    size_spec: line.size_spec,
    unit: line.unit,
    qty: String(line.qty),
    dest_zip: line.dest_zip,
    dest_city: line.dest_city ?? "",
    cadence: line.cadence,
  }));
}

const inputClass =
  "w-full min-w-[5.5rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900";

export default function BuyerRfqClient({
  token,
  initialRfq,
}: {
  token: string;
  initialRfq: BuyerRfqPublicView | null;
}) {
  const [rfq, setRfq] = useState<BuyerRfqPublicView | null>(initialRfq);
  const [buyerName, setBuyerName] = useState(initialRfq?.buyer_name ?? "");
  const [buyerCompany, setBuyerCompany] = useState(initialRfq?.buyer_company ?? "");
  const [buyerEmail, setBuyerEmail] = useState(initialRfq?.buyer_email ?? "");
  const [lines, setLines] = useState<LineDraft[]>(fromView(initialRfq));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialRfq ? "" : "This quote link is invalid or has expired.");
  const [saved, setSaved] = useState(false);

  const computed = useMemo(
    () =>
      lines.map((line) =>
        getLineSpecs({
          wireType: line.wire_type,
          gauge: line.gauge,
          finish: line.finish,
          sizeSpec: line.size_spec,
          unit: line.unit,
          qty: line.qty,
        })
      ),
    [lines]
  );
  const totalWeight = computed.reduce((sum, spec) => sum + spec.grossLb, 0);
  const editable = Boolean(rfq?.editable);
  const submitted = rfq?.status === "buyer_submitted" || rfq?.status === "vendors_invited" || rfq?.status === "quoted";

  function updateLine(id: string, patch: Partial<LineDraft>) {
    setLines((prev) =>
      prev.map((line) => {
        if (line.id !== id) return line;
        if (patch.wire_type && patch.wire_type !== line.wire_type) {
          const defaults = defaultLineForType(patch.wire_type as RfqWireType);
          return {
            ...line,
            wire_type: defaults.wireType,
            gauge: defaults.gauge,
            finish: defaults.finish,
            size_spec: defaults.sizeSpec,
            unit: defaults.unit,
          };
        }
        return { ...line, ...patch };
      })
    );
  }

  async function persist(submit: boolean) {
    if (!rfq) return;
    setBusy(true);
    setError("");
    setSaved(false);
    const res = await fetch(`/api/rfq/buyer/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        buyer_name: buyerName,
        buyer_company: buyerCompany,
        buyer_email: buyerEmail,
        submit,
        lines: lines.map((line) => ({
          id: /^[0-9a-f-]{36}$/i.test(line.id) ? line.id : undefined,
          wire_type: line.wire_type,
          gauge: line.gauge,
          finish: line.finish,
          size_spec: line.size_spec,
          unit: line.unit,
          qty: line.qty,
          dest_zip: line.dest_zip,
          dest_city: line.dest_city,
          cadence: line.cadence,
        })),
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to save this quote request.");
      return;
    }
    setRfq(data.rfq);
    setLines(fromView(data.rfq));
    setBuyerName(data.rfq.buyer_name || "");
    setBuyerCompany(data.rfq.buyer_company || "");
    setBuyerEmail(data.rfq.buyer_email || "");
    setSaved(true);
  }

  const banditHeader =
    rfq?.brand === "bandit" ? (
      <div className="border-b border-slate-200 bg-white px-4 py-4">
        <p className="text-lg font-semibold">Bandit Wire</p>
        <p className="text-xs text-slate-500">banditwire.com</p>
      </div>
    ) : null;

  if (!rfq) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center text-slate-900">
        <h1 className="text-xl font-semibold">Quote link unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">{error}</p>
      </div>
    );
  }

  if (submitted && !editable) {
    return (
      <div className="min-h-screen bg-white text-slate-900">
      {banditHeader}
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-semibold">Quote request received</h1>
        <p className="mt-2 text-sm text-slate-600">
          {rfq.rfq_number} is with vendors. Quotes are valid for {rfq.valid_days} days and assume commercial loading dock +
          forklift, standard receiving hours, ex-tax.
        </p>
        <div className="mt-6 overflow-x-auto rounded-lg border border-slate-200">
          <table className="min-w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                {["#", "Wire Spec", "Volume", "Ship-To", "Cadence"].map((col) => (
                  <th key={col} className="px-3 py-2 font-medium">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rfq.lines.map((line, idx) => (
                <tr key={line.id} className="border-t border-slate-100">
                  <td className="px-3 py-2">{idx + 1}</td>
                  <td className="px-3 py-2">{line.specs.summary}</td>
                  <td className="px-3 py-2">{line.specs.qtySummary}</td>
                  <td className="px-3 py-2">
                    {line.dest_city ? `${line.dest_city} ` : ""}
                    {line.dest_zip}
                  </td>
                  <td className="px-3 py-2">{line.cadence}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {banditHeader}
    <div className="mx-auto max-w-[96rem] px-4 py-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">{rfq.rfq_number}</p>
          <h1 className="text-2xl font-semibold">Request a 10-day quote</h1>
        </div>
        <p className="text-xs text-slate-500">{totalWeight.toLocaleString()} lb gross</p>
      </div>

      <div className="mb-4 grid gap-3 md:grid-cols-3">
        <label className="text-xs font-medium text-slate-600">
          Contact Name
          <input className={`${inputClass} mt-1`} value={buyerName} onChange={(e) => setBuyerName(e.target.value)} />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Company
          <input className={`${inputClass} mt-1`} value={buyerCompany} onChange={(e) => setBuyerCompany(e.target.value)} />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Email
          <input className={`${inputClass} mt-1`} type="email" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} />
        </label>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-[1400px] w-full text-left text-xs">
          <thead className="bg-slate-50 text-slate-500">
            <tr>
              {["#", "Wire Type", "Gauge", "Finish", "Length / Pack", "Unit", "Qty", "Full Pallet", "Pallet Fill & Weight", "Ship-To ZIP", "City, ST", "Cadence", ""].map(
                (col) => (
                  <th key={col || "actions"} className="px-2 py-2 font-medium">
                    {col}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {lines.map((line, idx) => {
              const spec = computed[idx];
              const wireType = (RFQ_WIRE_TYPES as readonly string[]).includes(line.wire_type)
                ? (line.wire_type as RfqWireType)
                : "Single-Loop Ties";
              return (
                <tr key={line.id} className="border-t border-slate-100 align-top">
                  <td className="px-2 py-2">{idx + 1}</td>
                  <td className="px-2 py-2">
                    <select className={inputClass} value={line.wire_type} onChange={(e) => updateLine(line.id, { wire_type: e.target.value })}>
                      {RFQ_WIRE_TYPES.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <select className={inputClass} value={line.gauge} onChange={(e) => updateLine(line.id, { gauge: e.target.value })}>
                      {RFQ_GAUGES.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <select className={inputClass} value={line.finish} onChange={(e) => updateLine(line.id, { finish: e.target.value })}>
                      {RFQ_FINISHES.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <select className={inputClass} value={line.size_spec} onChange={(e) => updateLine(line.id, { size_spec: e.target.value })}>
                      {RFQ_SIZE_OPTIONS[wireType].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <select className={inputClass} value={line.unit} onChange={(e) => updateLine(line.id, { unit: e.target.value })}>
                      {RFQ_UNIT_OPTIONS[wireType].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    <input className={inputClass} type="number" min={0} value={line.qty} onChange={(e) => updateLine(line.id, { qty: e.target.value })} />
                  </td>
                  <td className="px-2 py-2 whitespace-nowrap">{spec.fullPalletLabel}</td>
                  <td className="px-2 py-2">
                    <div className={spec.palletFillTone === "success" ? "text-emerald-700" : spec.palletFillTone === "warning" ? "text-amber-700" : "text-slate-600"}>
                      {spec.palletFillText}
                    </div>
                    <div className="text-slate-500">{spec.grossLb.toLocaleString()} lb gross</div>
                    {spec.snapQty !== undefined && spec.snapLabel && (
                      <button
                        type="button"
                        className="mt-1 text-xs font-semibold text-emerald-700 underline"
                        onClick={() => updateLine(line.id, { qty: String(spec.snapQty) })}
                      >
                        {spec.snapLabel}
                      </button>
                    )}
                  </td>
                  <td className="px-2 py-2">
                    <input className={inputClass} value={line.dest_zip} placeholder="ZIP" onChange={(e) => updateLine(line.id, { dest_zip: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <input className={inputClass} value={line.dest_city} placeholder="City, ST" onChange={(e) => updateLine(line.id, { dest_city: e.target.value })} />
                  </td>
                  <td className="px-2 py-2">
                    <select className={inputClass} value={line.cadence} onChange={(e) => updateLine(line.id, { cadence: e.target.value })}>
                      {RFQ_CADENCES.map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-2 py-2">
                    {lines.length > 1 ? (
                      <button type="button" className="text-xs text-slate-500 underline" onClick={() => setLines((prev) => prev.filter((row) => row.id !== line.id))}>
                        Remove
                      </button>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="rounded border border-slate-300 px-3 py-2 text-xs font-semibold"
          onClick={() => setLines((prev) => [...prev, emptyLine()])}
        >
          + Add Line
        </button>
        <p className="text-xs text-slate-600">
          Quotes are valid for 10 days and assume commercial loading dock + forklift, standard receiving hours, ex-tax.
        </p>
      </div>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {saved && rfq.status === "buyer_submitted" && (
        <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Quote request submitted. You can still edit these lines until vendors are invited.
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <button
          type="button"
          disabled={busy}
          className="rounded bg-slate-900 px-4 py-2 text-sm font-semibold disabled:opacity-60"
          style={{ color: "#ffffff" }}
          onClick={() => persist(true)}
        >
          {busy ? "Saving…" : "Submit Quote Request"}
        </button>
        {rfq.status === "buyer_submitted" && (
          <button type="button" disabled={busy} className="rounded border border-slate-300 px-4 py-2 text-sm" onClick={() => persist(true)}>
            Save edits
          </button>
        )}
      </div>
    </div>
    </div>
  );
}
