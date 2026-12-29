"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { AdminRfqListItem } from "@/lib/one-off-rfq";

export default function RfqsAdminClient() {
  const [rfqs, setRfqs] = useState<AdminRfqListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [brand, setBrand] = useState<"fvwire" | "bandit">("fvwire");
  const [buyerName, setBuyerName] = useState("");
  const [buyerCompany, setBuyerCompany] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [createdUrl, setCreatedUrl] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    const res = await fetch("/api/admin/rfqs", { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load RFQs.");
      setLoading(false);
      return;
    }
    setRfqs(data.rfqs || []);
    setLoading(false);
  }

  useEffect(() => {
    void load();
  }, []);

  async function createRfq(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/admin/rfqs", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        brand,
        buyer_name: buyerName,
        buyer_company: buyerCompany,
        buyer_email: buyerEmail,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to create RFQ.");
      return;
    }
    setCreatedUrl(data.buyer_url || "");
    setBuyerName("");
    setBuyerCompany("");
    setBuyerEmail("");
    await load();
  }

  async function copy(value: string) {
    await navigator.clipboard.writeText(value);
  }

  return (
    <div className="p-6 text-white">
      <div className="mb-6">
        <h1 className="text-2xl font-black">One-off RFQs</h1>
        <p className="mt-1 text-sm text-gray-400">Create a buyer magic link, invite blinded vendors, and compare landed quotes.</p>
      </div>

      <form onSubmit={createRfq} className="mb-8 grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 md:grid-cols-5">
        <label className="text-xs text-gray-400">
          Brand
          <select
            className="mt-1 w-full rounded border border-white/10 bg-black px-3 py-2 text-sm text-white"
            value={brand}
            onChange={(e) => setBrand(e.target.value === "bandit" ? "bandit" : "fvwire")}
          >
            <option value="fvwire">FV Wire (fvwire.com)</option>
            <option value="bandit">Bandit Wire (banditwire.com)</option>
          </select>
        </label>
        <label className="text-xs text-gray-400">
          Buyer name
          <input className="mt-1 w-full rounded border border-white/10 bg-black px-3 py-2 text-sm" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} />
        </label>
        <label className="text-xs text-gray-400">
          Company
          <input className="mt-1 w-full rounded border border-white/10 bg-black px-3 py-2 text-sm" value={buyerCompany} onChange={(e) => setBuyerCompany(e.target.value)} />
        </label>
        <label className="text-xs text-gray-400">
          Email
          <input className="mt-1 w-full rounded border border-white/10 bg-black px-3 py-2 text-sm" value={buyerEmail} onChange={(e) => setBuyerEmail(e.target.value)} />
        </label>
        <div className="flex items-end">
          <button type="submit" disabled={busy} className="w-full rounded bg-[#39FF14] px-3 py-2 text-sm font-bold text-black disabled:opacity-60">
            {busy ? "Creating…" : "Create RFQ"}
          </button>
        </div>
      </form>

      {createdUrl && (
        <div className="mb-6 rounded-lg border border-[#39FF14]/30 bg-[#39FF14]/10 px-4 py-3 text-sm">
          Buyer magic link:{" "}
          <button type="button" className="underline" onClick={() => copy(createdUrl)}>
            {createdUrl}
          </button>
        </div>
      )}
      {error && <p className="mb-4 text-sm text-red-400">{error}</p>}
      {loading ? (
        <p className="text-sm text-gray-500">Loading RFQs…</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-white/5 text-xs uppercase tracking-wide text-gray-400">
              <tr>
                {["RFQ", "Brand", "Buyer", "Status", "Lines", "Vendors", "Buyer link"].map((col) => (
                  <th key={col} className="px-3 py-2 font-medium">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rfqs.map((rfq) => (
                <tr key={rfq.id} className="border-t border-white/10">
                  <td className="px-3 py-2">
                    <Link href={`/admin/rfqs/${rfq.id}`} className="font-semibold text-[#39FF14]">
                      {rfq.rfq_number}
                    </Link>
                  </td>
                  <td className="px-3 py-2">{rfq.brand === "fvwire" ? "FV Wire" : "Bandit Wire"}</td>
                  <td className="px-3 py-2">{rfq.buyer_name || rfq.buyer_company || "—"}</td>
                  <td className="px-3 py-2">{rfq.status}</td>
                  <td className="px-3 py-2">{rfq.line_count}</td>
                  <td className="px-3 py-2">
                    {rfq.submitted_invite_count}/{rfq.invite_count}
                  </td>
                  <td className="px-3 py-2">
                    <button type="button" className="text-xs underline" onClick={() => copy(rfq.buyer_url)}>
                      Copy link
                    </button>
                  </td>
                </tr>
              ))}
              {!rfqs.length && (
                <tr>
                  <td className="px-3 py-6 text-gray-500" colSpan={7}>
                    No RFQs yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
