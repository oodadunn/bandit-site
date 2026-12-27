"use client";

import { useState } from "react";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";
import type { VendorRfqPublicView } from "@/lib/vendor-rfq-link";

export default function VendorRfqClient({
  token,
  initialQuote,
}: {
  token: string;
  initialQuote: VendorRfqPublicView | null;
}) {
  const [quote, setQuote] = useState<VendorRfqPublicView | null>(initialQuote);
  const [freightCost, setFreightCost] = useState(initialQuote?.submitted?.freight_cost || "");
  const [leadTime, setLeadTime] = useState(initialQuote?.submitted?.lead_time || "");
  const [originWarehouse, setOriginWarehouse] = useState(initialQuote?.submitted?.origin_warehouse || "");
  const [notes, setNotes] = useState(initialQuote?.submitted?.notes || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialQuote ? "" : "This quote link is invalid or has expired.");
  const [saved, setSaved] = useState(false);
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  function rfqIssues(): FieldIssue[] {
    const next: FieldIssue[] = [];
    if (!freightCost.trim()) {
      next.push({ id: "freight_cost", message: "Enter the LTL freight cost in dollars", targetId: "vendor-rfq-freight-cost" });
    }
    if (!leadTime.trim()) {
      next.push({ id: "lead_time", message: "Enter a lead time or ship window", targetId: "vendor-rfq-lead-time" });
    }
    return next;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!quote?.quote_open) return;
    const nextIssues = rfqIssues();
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
    const res = await fetch(`/api/vendor-rfq/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        freight_cost: freightCost,
        lead_time: leadTime,
        origin_warehouse: originWarehouse,
        notes,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to submit this freight quote.");
      if (data.quote) setQuote(data.quote);
      return;
    }
    setQuote(data.quote);
    setSaved(true);
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          <img src="/bandit-circle.png" alt="Bandit Wire" width={40} height={40} className="h-10 w-10 rounded-full" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Bandit Wire</p>
            <h1 className="text-xl font-black">Freight quote request</h1>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 pb-16">
        {!quote ? (
          <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
          </section>
        ) : (
          <div className="space-y-4">
            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <p className="text-sm text-[var(--text-secondary)]">
                {quote.vendor_contact_name ? `${quote.vendor_contact_name} · ` : ""}
                {quote.vendor_name}
              </p>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--text-tertiary)]">Destination</dt>
                  <dd className="mt-1 font-semibold">{quote.destination}</dd>
                </div>
                <div>
                  <dt className="text-xs uppercase tracking-wide text-[var(--text-tertiary)]">Receiving</dt>
                  <dd className="mt-1 font-semibold">{quote.receiving_type}</dd>
                </div>
                {quote.delivery_notes ? (
                  <div className="sm:col-span-2">
                    <dt className="text-xs uppercase tracking-wide text-[var(--text-tertiary)]">Delivery notes</dt>
                    <dd className="mt-1 whitespace-pre-wrap font-semibold">{quote.delivery_notes}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <h2 className="text-sm font-black uppercase tracking-wide">Wire to ship</h2>
              <ul className="mt-3 space-y-3">
                {quote.items.map((item) => (
                  <li key={`${item.sku}-${item.quantity}`} className="rounded-xl border border-[var(--border-default)] px-3 py-3 text-sm">
                    <p className="font-semibold">
                      {item.sku} · {item.name}
                    </p>
                    <p className="mt-1 text-[var(--text-secondary)]">
                      {[
                        item.gauge,
                        item.length,
                        item.ties_per_bundle != null ? `${item.ties_per_bundle} ties/bundle` : null,
                        item.weight_lb != null ? `${item.weight_lb} lb` : null,
                        item.quantity_label,
                        item.package_label,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            </section>

            {!quote.quote_open ? (
              <section className="rounded-2xl border border-[var(--green-border)] bg-[var(--green-bg)] p-5">
                <h2 className="text-lg font-black">Quote window closed</h2>
                <p className="mt-2 text-sm text-[var(--text-secondary)]">{quote.closed_message}</p>
                {quote.submitted ? (
                  <dl className="mt-4 space-y-2 text-sm">
                    {quote.submitted.freight_cost ? (
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-[var(--text-tertiary)]">Submitted freight</dt>
                        <dd className="font-semibold">${quote.submitted.freight_cost}</dd>
                      </div>
                    ) : null}
                    {quote.submitted.lead_time ? (
                      <div>
                        <dt className="text-xs uppercase tracking-wide text-[var(--text-tertiary)]">Lead time</dt>
                        <dd className="font-semibold">{quote.submitted.lead_time}</dd>
                      </div>
                    ) : null}
                  </dl>
                ) : null}
              </section>
            ) : (
              <form onSubmit={(event) => void onSubmit(event)} className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-4" noValidate>
                <div>
                  <h2 className="text-lg font-black">Submit freight quote</h2>
                  <p className="mt-1 text-sm text-[var(--text-secondary)]">
                    Enter LTL freight and lead time. You can update this quote until Bandit Wire selects a vendor.
                  </p>
                </div>
                <label className="block text-sm font-semibold" htmlFor="vendor-rfq-freight-cost">
                  LTL Freight Cost ($)
                  <input
                    id="vendor-rfq-freight-cost"
                    required
                    inputMode="decimal"
                    autoComplete="off"
                    value={freightCost}
                    onChange={(event) => {
                      setFreightCost(event.target.value);
                      setIssues((prev) => prev.filter((issue) => issue.id !== "freight_cost"));
                    }}
                    placeholder="185.00"
                    className={fieldControlClass(
                      "mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-3 py-3 text-base",
                      issues.some((issue) => issue.id === "freight_cost")
                    )}
                    aria-invalid={issues.some((issue) => issue.id === "freight_cost")}
                  />
                  <FieldError message={issues.find((issue) => issue.id === "freight_cost")?.message} />
                </label>
                <label className="block text-sm font-semibold" htmlFor="vendor-rfq-lead-time">
                  Lead Time / Ship Window
                  <input
                    id="vendor-rfq-lead-time"
                    required
                    value={leadTime}
                    onChange={(event) => {
                      setLeadTime(event.target.value);
                      setIssues((prev) => prev.filter((issue) => issue.id !== "lead_time"));
                    }}
                    placeholder="2-day transit, ships tomorrow"
                    className={fieldControlClass(
                      "mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-3 py-3 text-base",
                      issues.some((issue) => issue.id === "lead_time")
                    )}
                    aria-invalid={issues.some((issue) => issue.id === "lead_time")}
                  />
                  <FieldError message={issues.find((issue) => issue.id === "lead_time")?.message} />
                </label>
                <label className="block text-sm font-semibold">
                  Origin Warehouse
                  <input
                    value={originWarehouse}
                    onChange={(event) => setOriginWarehouse(event.target.value)}
                    placeholder="MO warehouse"
                    className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-3 py-3 text-base"
                  />
                </label>
                <label className="block text-sm font-semibold">
                  Notes
                  <textarea
                    value={notes}
                    onChange={(event) => setNotes(event.target.value)}
                    placeholder="Holiday closures, liftgate confirmation"
                    rows={3}
                    className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-3 py-3 text-base"
                  />
                </label>
                {issues.length ? <FormErrorSummary issues={issues} /> : null}
                {error ? <p className="text-sm text-red-500">{error}</p> : null}
                {saved ? <p className="text-sm font-semibold text-[var(--green-accent)]">Quote saved. You can update it until the window closes.</p> : null}
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-[#39FF14] px-4 py-3 text-base font-black text-black disabled:opacity-50"
                >
                  {busy ? "Saving…" : quote.submitted ? "Update Freight Quote" : "Submit Freight Quote"}
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
