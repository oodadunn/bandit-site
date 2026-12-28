"use client";

import { useState } from "react";
import { Copy, ExternalLink } from "lucide-react";

export type PricingMagicLinkSummary = {
  status: string;
  status_label: string;
  url: string | null;
  token: string | null;
  priority_note: string | null;
  expires_at: string | null;
  last_opened_at: string | null;
  submitted_at: string | null;
  pending_submission: {
    id: string;
    status: string;
    source: string;
    effective_date: string | null;
    warehouse_zips: string[];
    lead_time_days: number | null;
    uploaded_file_url: string | null;
    confirm_on_file: boolean;
    adjustment_note: string | null;
    line_count: number;
    lines: Array<{
      id: string;
      sku: string | null;
      description: string;
      unit: string | null;
      price: string | null;
      carton_price: string | null;
      stem_1800_price: string | null;
    }>;
    packaging_specs: Array<{
      family: string;
      label: string;
      units_per_pallet: string;
      pallet_length_in: string;
      pallet_width_in: string;
      pallet_height_in: string;
      pallet_tare_lb: string;
      freight_class: string;
      nmfc_item_code: string;
      is_stackable: string;
    }>;
    created_at: string;
  } | null;
};

export default function PricingMagicLinkPanel({
  vendorId,
  vendorName,
  summary,
  onUpdated,
}: {
  vendorId: string;
  vendorName: string;
  summary?: PricingMagicLinkSummary | null;
  onUpdated: () => Promise<void> | void;
}) {
  const [priorityNote, setPriorityNote] = useState(summary?.priority_note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copied, setCopied] = useState(false);
  const [promotePackaging, setPromotePackaging] = useState(true);
  const [updateZips, setUpdateZips] = useState(true);
  const link = summary ?? null;
  const pending = link?.pending_submission ?? null;

  async function generate() {
    setBusy(true);
    setError("");
    setNotice("");
    const res = await fetch(`/api/admin/vendors/${encodeURIComponent(vendorId)}/pricing-link`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ priority_note: priorityNote }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to generate a pricing magic link.");
      return;
    }
    setNotice("Magic link ready. Copy it or open the preview.");
    await onUpdated();
  }

  async function copyLink() {
    if (!link?.url) return;
    await navigator.clipboard.writeText(link.url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function review(decision: "approve" | "reject") {
    if (!pending) return;
    setBusy(true);
    setError("");
    setNotice("");
    const res = await fetch(`/api/admin/vendors/${encodeURIComponent(vendorId)}/pricing-link`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "review",
        submission_id: pending.id,
        decision,
        update_warehouse_zips: updateZips,
        promote_packaging: promotePackaging,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to review this submission.");
      return;
    }
    setNotice(decision === "approve" ? "Submission approved." : "Submission rejected.");
    await onUpdated();
  }

  return (
    <section className="rounded-xl border border-[var(--border-default)] bg-[var(--bg-card)] p-3 space-y-3 text-[var(--text-primary)]">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-widest text-[var(--green-accent)]">Pricing Magic Link</p>
          <p className="text-sm text-[var(--text-secondary)]">{vendorName}</p>
        </div>
        <span className="rounded-full bg-[var(--bg-secondary)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)]">
          {link?.status_label || "No link"}
        </span>
      </div>
      <label className="block text-xs font-semibold text-[var(--text-secondary)]">
        Priority / RFQ Note
        <input
          value={priorityNote}
          onChange={(event) => setPriorityNote(event.target.value)}
          placeholder="Active Chicago 60632 inquiry for 10/11/12 ga box wire & tall stems"
          className="mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-3 py-2 text-sm text-[var(--text-primary)]"
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => void generate()}
          className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
        >
          {link?.url ? "Rotate magic link" : "Generate magic link"}
        </button>
        <button
          type="button"
          disabled={!link?.url}
          onClick={() => void copyLink()}
          className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)] disabled:opacity-40"
        >
          <Copy size={14} /> {copied ? "Copied" : "Copy Link"}
        </button>
        {link?.url ? (
          <a
            href={link.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-default)] px-3 py-2 text-sm font-semibold text-[var(--text-primary)]"
          >
            <ExternalLink size={14} /> Open Preview
          </a>
        ) : null}
      </div>
      {link?.url ? <p className="break-all text-xs font-semibold text-[var(--green-accent)]">{link.url}</p> : null}
      {link?.priority_note ? <p className="text-xs font-semibold text-amber-700">Priority: {link.priority_note}</p> : null}
      {error ? <p className="text-xs text-red-500">{error}</p> : null}
      {notice ? <p className="text-xs font-semibold text-[var(--green-accent)]">{notice}</p> : null}

      {pending ? (
        <div className="space-y-2 rounded-lg border border-[var(--border-default)] p-3">
          <p className="text-sm font-semibold text-[var(--text-primary)]">Submitted pricing pending review</p>
          <p className="text-xs text-[var(--text-secondary)]">
            {pending.line_count} lines
            {pending.effective_date ? ` · effective ${pending.effective_date}` : ""}
            {pending.uploaded_file_url ? ` · file ${pending.uploaded_file_url}` : ""}
            {pending.warehouse_zips.length ? ` · ZIPs ${pending.warehouse_zips.join(", ")}` : ""}
            {pending.confirm_on_file ? " · vendor confirmed on-file prices" : ""}
          </p>
          {pending.adjustment_note ? <p className="text-xs text-amber-700">{pending.adjustment_note}</p> : null}
          {pending.lines.length ? (
            <ul className="max-h-40 overflow-auto text-xs text-[var(--text-secondary)] space-y-1">
              {pending.lines.slice(0, 12).map((line) => (
                <li key={line.id}>
                  {line.sku || line.description}: {line.carton_price || line.stem_1800_price || line.price || "—"}{" "}
                  {line.unit || ""}
                </li>
              ))}
            </ul>
          ) : null}
          {pending.packaging_specs.some((spec) => spec.units_per_pallet || spec.freight_class || spec.pallet_length_in) ? (
            <ul className="text-xs text-[var(--text-secondary)] space-y-1">
              {pending.packaging_specs
                .filter((spec) => spec.units_per_pallet || spec.freight_class || spec.pallet_length_in)
                .map((spec) => (
                  <li key={spec.family}>
                    {spec.label}: {spec.units_per_pallet || "—"} / pallet · {spec.pallet_length_in || "—"}×
                    {spec.pallet_width_in || "—"}×{spec.pallet_height_in || "—"} · class {spec.freight_class || "—"}
                  </li>
                ))}
            </ul>
          ) : null}
          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
            <input type="checkbox" checked={updateZips} onChange={(event) => setUpdateZips(event.target.checked)} />
            Update vendor warehouse ZIPs on approval
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={promotePackaging}
              onChange={(event) => setPromotePackaging(event.target.checked)}
            />
            Promote verified pallet specs into LTL packaging
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void review("approve")}
              className="rounded-lg bg-[#39FF14] px-3 py-2 text-xs font-semibold text-black disabled:opacity-50"
            >
              Approve submission
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void review("reject")}
              className="rounded-lg border border-[var(--border-default)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] disabled:opacity-50"
            >
              Reject
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
