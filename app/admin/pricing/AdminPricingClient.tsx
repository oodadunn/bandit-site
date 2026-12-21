"use client";

import { useEffect, useMemo, useState } from "react";
import { getWireSku } from "@/lib/wire-catalog";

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
  };
  comparison: Comparison[];
};
type Vendor = { id: string; name: string; contactName: string | null; emails: string[] };

function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function comparisonAtMargin(item: QueueItem, marginPct: number): Comparison[] {
  const margin = marginPct / 100;
  const underRate = item.parsed.underPalletPerLb != null ? Math.round((item.parsed.underPalletPerLb / (1 - margin)) * 100) / 100 : null;
  const fullRate = item.parsed.fullPalletPerLb != null ? Math.round((item.parsed.fullPalletPerLb / (1 - margin)) * 100) / 100 : null;
  return item.comparison.map((row) => {
    const product = getWireSku(row.sku);
    if (!product || underRate == null) return row;
    const newBundle = money(Math.round(product.weightLb * underRate * 100));
    const newPallet =
      product.bundlesPerGaylord != null && fullRate != null
        ? money(Math.round(product.weightLb * fullRate * 100) * product.bundlesPerGaylord)
        : row.newPallet;
    return { ...row, newBundle, newPallet };
  });
}

function SkuComparisonTable({ rows }: { rows: Comparison[] }) {
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState(false);
  const filtered = rows.filter((row) => row.sku.toLowerCase().includes(query.trim().toLowerCase()));
  const visible = expanded || query.trim() ? filtered : filtered.slice(0, 8);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <input
          className="input-field max-w-xs"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search SKUs"
        />
        <button className="btn-secondary" type="button" onClick={() => setExpanded((value) => !value)}>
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
  initialToken,
}: {
  initialSubmissionId: string | null;
  initialToken: string | null;
}) {
  const [authed, setAuthed] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [items, setItems] = useState<QueueItem[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [margins, setMargins] = useState<Record<string, string>>({});
  const [magicUrl, setMagicUrl] = useState("");
  const [vendorEmail, setVendorEmail] = useState("");
  const [vendorName, setVendorName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  async function loadQueue() {
    const res = await fetch("/api/admin/pricing/queue", { credentials: "include" });
    if (res.status === 401) {
      setAuthed(false);
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load queue.");
      return;
    }
    setAuthed(true);
    setItems(data.items);
    setVendors(data.vendors);
    if (!vendorEmail && data.vendors[0]?.emails?.[0]) setVendorEmail(data.vendors[0].emails[0]);
    if (!vendorName && data.vendors[0]?.name) setVendorName(data.vendors[0].name);
  }

  useEffect(() => {
    async function boot() {
      if (initialToken) {
        await fetch("/api/admin/pricing/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ token: initialToken }),
        });
      } else {
        await fetch("/api/admin/pricing/auth", { credentials: "include" });
      }
      await loadQueue();
    }
    void boot();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialToken]);

  const focused = useMemo(
    () => items.find((item) => item.id === initialSubmissionId) ?? null,
    [items, initialSubmissionId]
  );

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/pricing/auth", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ password }),
    });
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Invalid password");
      return;
    }
    await loadQueue();
  }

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

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center px-4" style={{ backgroundColor: "var(--bg-primary)" }}>
        <form onSubmit={login} className="card-dark w-full max-w-md space-y-4">
          <h1 className="text-2xl font-black text-white">Pricing approval</h1>
          <p className="text-sm text-gray-400">Enter the admin pricing password or open a signed approval link.</p>
          <input className="input-field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Admin pricing secret" />
          {error && <p className="text-sm text-red-400">{error}</p>}
          <button className="btn-primary w-full" type="submit">Unlock queue</button>
        </form>
      </div>
    );
  }

  const list = focused ? [focused, ...items.filter((i) => i.id !== focused.id)] : items;

  return (
    <div className="min-h-screen py-10 px-4" style={{ backgroundColor: "var(--bg-primary)" }}>
      <div className="max-w-5xl mx-auto space-y-8">
        <div>
          <h1 className="text-3xl font-black text-white">Vendor pricing queue</h1>
          <p className="text-gray-400 mt-2">Review inbound cost updates, set margin, and publish customer bundle and pallet prices.</p>
        </div>

        <div className="card-dark space-y-3">
          <h2 className="text-lg font-bold text-white">Generate vendor magic link</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input className="input-field" value={vendorName} onChange={(e) => setVendorName(e.target.value)} placeholder="Vendor company" />
            <input className="input-field" value={vendorEmail} onChange={(e) => setVendorEmail(e.target.value)} placeholder="Vendor email" />
          </div>
          <button className="btn-secondary" type="button" onClick={() => void mintLink()}>Generate Vendor Magic Link</button>
          {magicUrl && (
            <p className="text-sm break-all text-[#39FF14]">
              <a href={magicUrl}>{magicUrl}</a>
            </p>
          )}
          {vendors.length > 0 && (
            <p className="text-xs text-gray-500">Known vendors: {vendors.map((v) => v.name).join(", ")}</p>
          )}
        </div>

        {error && <p className="text-sm text-red-400">{error}</p>}

        {list.length === 0 ? (
          <div className="card-dark text-gray-400">No pending submissions.</div>
        ) : (
          list.map((item) => {
            const flags = Array.isArray(item.flags) ? (item.flags as Flag[]) : [];
            const comparison = comparisonAtMargin(item, Number(margins[item.id] ?? "25") || 25);
            const blocked = Boolean(item.approvalBlockedReason);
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
                  </div>
                  <label className="text-sm text-gray-300">
                    Margin %
                    <input
                      className="input-field mt-1 w-24"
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
                      className="btn-primary"
                      disabled={busyId === item.id || blocked}
                      aria-disabled={busyId === item.id || blocked}
                      onClick={() => void decide(item.id, "approve")}
                    >
                      {item.effectiveDate && item.effectiveDate > new Date().toISOString().slice(0, 10)
                        ? "Approve for Effective Date"
                        : "Approve & Publish"}
                    </button>
                    <button className="btn-secondary" disabled={busyId === item.id} onClick={() => void decide(item.id, "reject")}>
                      Reject
                    </button>
                    {blocked ? <p className="text-sm text-red-400">{item.approvalBlockedReason}</p> : null}
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
