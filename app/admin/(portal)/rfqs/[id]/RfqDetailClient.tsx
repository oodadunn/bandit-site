"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { AdminRfqDetail } from "@/lib/one-off-rfq";
import { lineLandedCost, money, sellFromLanded } from "@/lib/rfq-pallet";

const MARGIN_PRESETS = ["12", "15", "20", "25"];

export default function RfqDetailClient({ id }: { id: string }) {
  const [detail, setDetail] = useState<(AdminRfqDetail & { quote_summary?: string }) | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<string[]>([]);
  const [margin, setMargin] = useState("20");
  const [customMargin, setCustomMargin] = useState("");
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    const res = await fetch(`/api/admin/rfqs/${encodeURIComponent(id)}`, { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load RFQ.");
      setLoading(false);
      return;
    }
    setDetail(data);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, [id]);

  const marginPct = Number(customMargin || margin) || 20;

  const comparison = useMemo(() => {
    if (!detail) return [];
    return detail.lines.map((line) => {
      const vendorLanded = detail.vendors.map((vendor) => {
        const quote = vendor.quotes.find((row) => row.line_item_id === line.id);
        const landed =
          quote?.unit_price != null
            ? lineLandedCost(line.specs.billingUnits, quote.unit_price, quote.freight_usd ?? 0).landed
            : null;
        return { vendor, landed, submitted: vendor.invite.status === "submitted" };
      });
      const priced = vendorLanded.filter((row) => row.landed != null) as Array<{
        vendor: (typeof detail.vendors)[number];
        landed: number;
        submitted: boolean;
      }>;
      const best = priced.reduce<(typeof priced)[number] | null>(
        (winner, row) => (!winner || row.landed < winner.landed ? row : winner),
        null
      );
      return { line, vendorLanded, best };
    });
  }, [detail]);

  const split = comparison.reduce(
    (acc, row) => {
      if (!row.best) return acc;
      const sell = sellFromLanded(row.best.landed, marginPct);
      return { landed: acc.landed + row.best.landed, sell: acc.sell + sell, profit: acc.profit + (sell - row.best.landed) };
    },
    { landed: 0, sell: 0, profit: 0 }
  );

  async function copy(label: string, value: string) {
    await navigator.clipboard.writeText(value);
    setCopied(label);
  }

  async function invite() {
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/rfqs/${encodeURIComponent(id)}`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ vendor_ids: selected }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to invite vendors.");
      return;
    }
    setDetail(data);
    setSelected([]);
  }

  const quoteSummary = useMemo(() => {
    if (!detail) return "";
    const brandName = detail.rfq.brand === "fvwire" ? "FV Wire" : "Bandit Wire";
    const rows = comparison.map((row, index) => {
      const sell = row.best ? sellFromLanded(row.best.landed, marginPct) : 0;
      return `${index + 1}. ${row.line.specs.summary} — ${row.line.specs.qtySummary}\n   ${row.line.dest_city ? `${row.line.dest_city} ` : ""}${row.line.dest_zip}\n   Delivered: ${money(sell)}`;
    });
    return [
      `${brandName} 10-Day Delivered Quote`,
      detail.rfq.rfq_number,
      `Valid ${detail.rfq.valid_days} days · Commercial dock + forklift · Ex-tax`,
      "",
      ...rows,
      "",
      `Total delivered: ${money(split.sell)}`,
    ].join("\n");
  }, [comparison, detail, marginPct, split.sell]);

  if (loading) return <div className="p-6 text-sm text-gray-500">Loading RFQ…</div>;
  if (!detail) return <div className="p-6 text-sm text-red-400">{error || "RFQ not found."}</div>;

  return (
    <div className="p-6 text-white">
      <Link href="/admin/rfqs" className="text-xs text-gray-400 underline">
        ← All RFQs
      </Link>
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">{detail.rfq.rfq_number}</h1>
          <p className="text-sm text-gray-400">
            {detail.rfq.brand === "fvwire" ? "FV Wire" : "Bandit Wire"} · {detail.rfq.status} ·{" "}
            {detail.rfq.buyer_name || "Buyer TBD"} {detail.rfq.buyer_company ? `· ${detail.rfq.buyer_company}` : ""}
          </p>
        </div>
        <button type="button" className="rounded border border-white/20 px-3 py-2 text-xs" onClick={() => copy("buyer", detail.buyer_url)}>
          {copied === "buyer" ? "Copied buyer link" : "Copy buyer magic link"}
        </button>
      </div>
      <p className="mt-2 break-all text-xs text-gray-500">{detail.buyer_url}</p>

      <section className="mt-6 rounded-xl border border-white/10 p-4">
        <h2 className="text-sm font-bold">Invite blinded vendors</h2>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          {detail.available_vendors.map((vendor) => (
            <label key={vendor.id} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={selected.includes(vendor.id)}
                onChange={(e) =>
                  setSelected((prev) => (e.target.checked ? [...prev, vendor.id] : prev.filter((id) => id !== vendor.id)))
                }
              />
              {vendor.name}
              {vendor.contact_name ? ` (${vendor.contact_name})` : ""}
            </label>
          ))}
        </div>
        <button
          type="button"
          disabled={busy || !selected.length}
          onClick={() => invite()}
          className="mt-3 rounded bg-[#39FF14] px-3 py-2 text-xs font-bold text-black disabled:opacity-50"
        >
          Generate vendor magic links
        </button>
        <div className="mt-4 space-y-2">
          {detail.vendors.map((vendor) => (
            <div key={vendor.invite.id} className="rounded border border-white/10 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {vendor.invite.vendor_name} · {vendor.invite.status}
                </span>
                <button type="button" className="underline" onClick={() => copy(vendor.invite.id, vendor.invite.vendor_url)}>
                  {copied === vendor.invite.id ? "Copied" : "Copy vendor link"}
                </button>
              </div>
              <p className="mt-1 break-all text-gray-500">{vendor.invite.vendor_url}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-6 rounded-xl border border-white/10 p-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-sm font-bold">Per-line comparison & margin builder</h2>
          <div className="flex flex-wrap gap-2">
            {MARGIN_PRESETS.map((value) => (
              <button
                key={value}
                type="button"
                className={`rounded px-2 py-1 text-xs ${margin === value && !customMargin ? "bg-[#39FF14] text-black" : "border border-white/20"}`}
                onClick={() => {
                  setMargin(value);
                  setCustomMargin("");
                }}
              >
                {value}%
              </button>
            ))}
            <input
              className="w-20 rounded border border-white/20 px-2 py-1 text-xs"
              style={{ background: "#000", color: "#fff" }}
              placeholder="Custom"
              value={customMargin}
              onChange={(e) => setCustomMargin(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded border border-white/10 px-3 py-2">
            <p className="text-xs text-gray-400">Best landed cost</p>
            <p className="text-lg font-bold">{money(split.landed)}</p>
          </div>
          <div className="rounded border border-white/10 px-3 py-2">
            <p className="text-xs text-gray-400">10-day quote ({marginPct}% GM)</p>
            <p className="text-lg font-bold">{money(split.sell)}</p>
          </div>
          <div className="rounded border border-white/10 px-3 py-2">
            <p className="text-xs text-gray-400">Gross profit</p>
            <p className="text-lg font-bold">{money(split.profit)}</p>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="min-w-full text-left text-xs">
            <thead className="text-gray-400">
              <tr>
                <th className="px-2 py-2">#</th>
                <th className="px-2 py-2">Wire Spec & Volume</th>
                <th className="px-2 py-2">Destination</th>
                {detail.vendors.map((vendor) => (
                  <th key={vendor.invite.id} className="px-2 py-2">
                    {vendor.invite.vendor_name} landed
                  </th>
                ))}
                <th className="px-2 py-2">Best vendor</th>
                <th className="px-2 py-2">Quote ({marginPct}% GM)</th>
              </tr>
            </thead>
            <tbody>
              {comparison.map((row, idx) => (
                <tr key={row.line.id} className="border-t border-white/10">
                  <td className="px-2 py-2">{idx + 1}</td>
                  <td className="px-2 py-2">
                    {row.line.specs.summary} ({row.line.specs.qtySummary})
                  </td>
                  <td className="px-2 py-2">
                    {row.line.dest_city ? `${row.line.dest_city} ` : ""}
                    {row.line.dest_zip}
                  </td>
                  {row.vendorLanded.map((vendor) => (
                    <td
                      key={vendor.vendor.invite.id}
                      className={`px-2 py-2 ${row.best && vendor.landed === row.best.landed ? "text-[#39FF14]" : ""}`}
                    >
                      {vendor.landed == null ? "—" : money(vendor.landed)}
                    </td>
                  ))}
                  <td className="px-2 py-2">{row.best?.vendor.invite.vendor_name || "—"}</td>
                  <td className="px-2 py-2">{row.best ? money(sellFromLanded(row.best.landed, marginPct)) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          className="mt-4 rounded border border-white/20 px-3 py-2 text-xs"
          onClick={() => copy("quote", quoteSummary)}
        >
          {copied === "quote" ? "Copied quote summary" : "Copy 10-day buyer quote"}
        </button>
        <pre className="mt-3 whitespace-pre-wrap rounded bg-black/40 p-3 text-xs text-gray-300">{quoteSummary}</pre>
      </section>
      {error && <p className="mt-4 text-sm text-red-400">{error}</p>}
    </div>
  );
}
