"use client";

import { useEffect, useMemo, useState } from "react";
import { formatChicagoDateLabel } from "@/lib/chicago-date";
import type { PublishedRetailSnapshot } from "@/lib/pricing";
import { comparisonRowsForMargin, DEFAULT_MARGIN } from "@/lib/vendor-pricing-math";
import VendorCostComparison from "@/components/admin/VendorCostComparison";
import VendorPriceSheetUploader from "@/components/admin/VendorPriceSheetUploader";

type SkuCostOverride = {
  weightLb?: number;
  fullPalletPriceUsd?: number;
  underPalletPriceUsd?: number;
  bundlesPerGaylord?: number | null;
};

type Flag = { code?: string; message?: string; severity?: string };
type Comparison = {
  sku: string;
  oldBundle: string;
  newBundle: string;
  oldPallet: string | null;
  newPallet: string | null;
};
type QueueItem = {
  id: string;
  vendorName: string;
  contactName: string | null;
  source: string;
  senderEmail: string | null;
  sourceFilename: string | null;
  effectiveDate: string | null;
  status: string;
  flags: Flag[] | unknown;
  skuMatched: number;
  catalogSkuCount: number;
  unmatchedSkus: string[];
  approvalBlockedReason: string | null;
  parsed: {
    fullPalletPerLb: number | null;
    underPalletPerLb: number | null;
    stumpPerSpool: number | null;
    boxPer100lb: number | null;
    skuOverrides?: Record<string, SkuCostOverride>;
    genericRowCount?: number;
  };
  publishRetailOnApprove?: boolean;
  comparison: Comparison[];
};
type Vendor = { id: string; name: string; contactName: string | null; emails: string[] };
type LiveStatus = {
  today: string;
  live: {
    source: "published" | "fallback";
    sourceLabel: string;
    effectiveDate: string | null;
    underPalletRetailPerLb: number;
    fullPalletRetailPerLb: number;
    snapshot: PublishedRetailSnapshot;
  };
  scheduled: Array<{
    effectiveDate: string;
    publishedAt: string;
    underPalletRetailPerLb: number;
    fullPalletRetailPerLb: number;
    label: string;
  }>;
  publishedRowCount: number;
};

function SkuComparisonTable({ rows }: { rows: Comparison[] }) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const filtered = rows.filter((row) => row.sku.toLowerCase().includes(query.trim().toLowerCase()));
  const visible = expanded || query.trim() ? filtered : filtered.slice(0, 8);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input-field max-w-xs text-sm"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search SKUs"
        />
        <button
          className="rounded-md border border-white/15 px-3 py-2 text-sm font-semibold text-white"
          type="button"
          onClick={() => setExpanded((value) => !value)}
        >
          {expanded ? "Collapse SKU table" : `Show all ${rows.length} SKUs`}
        </button>
      </div>
      <div className="overflow-x-auto max-h-[28rem]">
        <table className="w-full min-w-[36rem] text-sm">
          <thead>
            <tr className="text-left text-gray-400">
              <th className="py-2">SKU</th>
              <th>Bundle old → new</th>
              <th>Full pallet old → new</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((row) => (
              <tr key={row.sku} className="border-t border-white/5 text-white">
                <td className="py-2 font-mono whitespace-nowrap">{row.sku}</td>
                <td className="whitespace-nowrap">
                  {row.oldBundle} → {row.newBundle}
                </td>
                <td className="whitespace-nowrap">
                  {row.oldPallet ?? "n/a"} → {row.newPallet ?? "n/a"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!expanded && !query.trim() && rows.length > 8 ? (
        <p className="text-xs text-gray-500">Showing 8 of {rows.length} catalog SKUs. Expand or search to review the full sheet.</p>
      ) : null}
    </div>
  );
}

export default function AdminPricingClient({
  initialSubmissionId,
  initialVendorId,
  startUpload,
}: {
  initialSubmissionId: string | null;
  initialVendorId?: string | null;
  startUpload?: boolean;
}) {
  const [error, setError] = useState("");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [status, setStatus] = useState<LiveStatus | null>(null);
  const [margins, setMargins] = useState<Record<string, string>>({});
  const [magicUrl, setMagicUrl] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadQueue() {
    const res = await fetch("/api/admin/pricing/queue", { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin?next=/admin/pricing";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load queue.");
      return;
    }
    setItems(data.items);
    setVendors(data.vendors);
    setStatus(data.status);
    if (!vendorEmail && data.vendors[0]?.emails?.[0]) setVendorEmail(data.vendors[0].emails[0]);
    if (!vendorName && data.vendors[0]?.name) setVendorName(data.vendors[0].name);
  }

  useEffect(() => {
    void loadQueue();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focused = useMemo(
    () => items.find((item) => item.id === initialSubmissionId) ?? null,
    [items, initialSubmissionId]
  );

  async function decide(id: string, decision: "approve" | "reject") {
    setBusyId(id);
    const marginPct = Number(margins[id] ?? "25");
    const res = await fetch("/api/admin/pricing/decision", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ submissionId: id, decision, margin: marginPct / 100 }),
    });
    const data = await res.json();
    setBusyId(null);
    if (!data.ok) {
      setError(data.error || "Decision failed.");
      return;
    }
    await loadQueue();
  }

  async function mintLink() {
    setError("");
    const res = await fetch("/api/vendor-pricing/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ email: vendorEmail, vendorName }),
    });
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to generate link.");
      return;
    }
    setMagicUrl(data.url);
  }

  const list = focused ? [focused, ...items.filter((i) => i.id !== focused.id)] : items;
  const today = status?.today ?? "";
  const baseline = status?.live.snapshot;

  return (
    <div className="text-white pb-20">
      <div className="max-w-5xl mx-auto px-6 lg:px-10 pt-10 space-y-8">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-gray-500">Catalog</p>
          <h1 className="text-3xl font-black text-white">Pricing</h1>
          <p className="text-gray-400 mt-2">Review inbound cost updates, set margin, and publish customer bundle and pallet prices.</p>
        </div>

        <VendorPriceSheetUploader initialVendorId={initialVendorId} startOpen={startUpload} />
        <VendorCostComparison />

        {status && (
          <div className="grid gap-4 md:grid-cols-2">
            <section className="card-dark space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#39FF14]">Currently Active Live Pricing</p>
              <p className="text-lg font-black text-white">
                {status.live.source === "fallback" ? "Fallback" : formatChicagoDateLabel(status.live.effectiveDate)}
              </p>
              <p className="text-sm text-gray-400">
                {status.live.source === "fallback"
                  ? "No published retail rows exist yet. Comparisons use the hardcoded catalog fallback."
                  : `Effective ${formatChicagoDateLabel(status.live.effectiveDate)} · Central Time today is ${status.today}`}
              </p>
              <p className="text-sm text-gray-300">
                Under pallet ${status.live.underPalletRetailPerLb.toFixed(2)}/lb · Full pallet ${status.live.fullPalletRetailPerLb.toFixed(2)}/lb
              </p>
            </section>
            <section className="card-dark space-y-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-yellow-400">Approved Scheduled Future Pricing</p>
              {status.scheduled.length === 0 ? (
                <p className="text-sm text-gray-400">No approved future sheet is scheduled.</p>
              ) : (
                status.scheduled.map((row) => (
                  <div key={`${row.effectiveDate}-${row.publishedAt}`}>
                    <p className="text-sm font-semibold text-white">Approved – scheduled for {formatChicagoDateLabel(row.effectiveDate)}</p>
                    <p className="text-xs text-gray-400">
                      Under pallet ${row.underPalletRetailPerLb.toFixed(2)}/lb · Full pallet ${row.fullPalletRetailPerLb.toFixed(2)}/lb
                    </p>
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        <div className="card-dark space-y-3">
          <h2 className="text-lg font-bold text-white">Generate vendor magic link</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              className="input-field text-sm"
              value={vendorName}
              onChange={(e) => setVendorName(e.target.value)}
              placeholder="Vendor company"
            />
            <input
              className="input-field text-sm"
              value={vendorEmail}
              onChange={(e) => setVendorEmail(e.target.value)}
              placeholder="Vendor email"
            />
          </div>
          <button className="rounded-md border border-white/15 px-3 py-2 text-sm font-semibold text-white" type="button" onClick={() => void mintLink()}>
            Generate Vendor Magic Link
          </button>
          {magicUrl && (
            <p className="text-sm break-all text-[#39FF14]">
              <a href={magicUrl}>{magicUrl}</a>
            </p>
          )}
          {vendors.length > 0 && <p className="text-xs text-gray-500">Known vendors: {vendors.map((v) => v.name).join(", ")}</p>}
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {list.length === 0 ? (
          <div className="card-dark text-gray-400">No pending submissions.</div>
        ) : (
          list.map((item) => {
            const flags = Array.isArray(item.flags) ? (item.flags as Flag[]) : [];
            const margin = (Number(margins[item.id] ?? "25") || 25) / 100;
            const comparison = baseline
              ? comparisonRowsForMargin(
                  {
                    fullPalletPerLb: item.parsed.fullPalletPerLb,
                    underPalletPerLb: item.parsed.underPalletPerLb,
                    stumpPerSpool: item.parsed.stumpPerSpool,
                    boxPer100lb: item.parsed.boxPer100lb,
                    skuOverrides: item.parsed.skuOverrides,
                  },
                  margin || DEFAULT_MARGIN,
                  baseline
                )
              : item.comparison;
            const blocked = Boolean(item.approvalBlockedReason);
            const alreadyDecided = item.status !== "pending_approval";
            const publishRetail = item.publishRetailOnApprove !== false;
            return (
              <article key={item.id} className="card-dark space-y-4">
                <div className="flex flex-wrap justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-bold text-white">{item.vendorName}</h2>
                    <p className="text-sm text-gray-400">
                      {item.source} · {item.senderEmail || "no sender"} · {item.sourceFilename || "email body"} · effective {item.effectiveDate || "today"} · {item.status}
                    </p>
                    <p className="text-sm text-gray-300 mt-1">
                      {item.skuMatched} of {item.catalogSkuCount} catalog SKUs matched
                      {item.unmatchedSkus?.length ? ` · unmatched: ${item.unmatchedSkus.slice(0, 8).join(", ")}${item.unmatchedSkus.length > 8 ? "…" : ""}` : ""}
                    </p>
                    <p className="text-xs text-gray-500 mt-1">
                      Old prices compare against {status?.live.source === "fallback" ? "Fallback catalog" : "currently active published retail"}.
                    </p>
                  </div>
                  <label className="text-sm text-gray-300">
                    Margin %
                    <input
                      className="input-field mt-1 w-24 text-sm"
                      value={margins[item.id] ?? "25"}
                      onChange={(e) => setMargins((prev) => ({ ...prev, [item.id]: e.target.value }))}
                    />
                  </label>
                </div>
                <p className="text-sm text-gray-300">
                  Vendor cost: full pallet {item.parsed.fullPalletPerLb ?? "—"} /lb · under pallet {item.parsed.underPalletPerLb ?? "—"} /lb
                  {item.parsed.stumpPerSpool != null ? ` · stump ${item.parsed.stumpPerSpool}/spool` : " · spools quoted as needed"}
                  {item.parsed.boxPer100lb != null ? ` · box ${item.parsed.boxPer100lb}/box` : ""}
                </p>
                {flags.length > 0 && (
                  <ul className="text-sm text-amber-300 list-disc pl-5">
                    {flags.map((flag, idx) => (
                      <li key={idx} className={flag.severity === "error" ? "text-red-400" : undefined}>
                        {flag.message || flag.code}
                      </li>
                    ))}
                  </ul>
                )}
                <SkuComparisonTable rows={comparison} />
                {item.status === "pending_approval" && (
                  <div className="flex flex-wrap gap-3 items-center">
                    <button
                      className="rounded-md bg-[#39FF14] px-3 py-2 text-sm font-bold text-black disabled:opacity-50"
                      disabled={busyId === item.id || blocked || alreadyDecided}
                      aria-disabled={busyId === item.id || blocked || alreadyDecided}
                      onClick={() => void decide(item.id, "approve")}
                    >
                      {publishRetail
                        ? item.effectiveDate && today && item.effectiveDate > today
                          ? "Approve for Effective Date"
                          : "Approve & Publish"
                        : "Approve vendor costs"}
                    </button>
                    <button
                      className="rounded-md border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                      disabled={busyId === item.id}
                      onClick={() => void decide(item.id, "reject")}
                    >
                      Reject
                    </button>
                    {blocked ? <p className="text-sm text-red-400">{item.approvalBlockedReason}</p> : null}
                  </div>
                )}
                {item.status === "scheduled" && (
                  <p className="text-sm text-yellow-300">Approved – scheduled for {formatChicagoDateLabel(item.effectiveDate)}. This sheet cannot be approved again.</p>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
