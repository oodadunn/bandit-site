"use client";

import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, Copy, Mail, RefreshCw } from "lucide-react";
import { useConfirmDialog } from "@/components/ConfirmDialog";
import {
  VENDOR_APPLY_URL,
  isCheckRemittanceMethod,
  isExceptionVendorPaymentTerms,
  vendorRemittanceMethodLabel,
} from "@/lib/vendor-onboarding-shared";
import PricingMagicLinkPanel, { type PricingMagicLinkSummary } from "./PricingMagicLinkPanel";

type MercurySync = {
  configured: boolean;
  ok: boolean;
  synced_at: string | null;
  status: "synced" | "not_configured" | "error";
  message: string;
  matched: number;
  updated: number;
  waiting: number;
};

type Vendor = {
  id: string;
  name: string;
  dba_name: string | null;
  email: string | null;
  contact_name: string | null;
  phone: string | null;
  payment_terms: string;
  remit_email: string | null;
  remittance_method: string;
  remit_mailing_address: string | null;
  lead_time_days: number | null;
  warehouse_zips: string[];
  product_lines: string[];
  onboarding_status: "pending" | "approved" | "rejected";
  w9_received_at: string | null;
  w9_storage_path: string | null;
  w9_signed_url: string | null;
  mercury_remittance_verified_at: string | null;
  onboarding_submitted_at: string | null;
  approved_at: string | null;
  notes: string | null;
  active: boolean;
  pricing_magic_link?: PricingMagicLinkSummary | null;
};

function statusBadge(status: Vendor["onboarding_status"]) {
  if (status === "approved") return "bg-[#39FF14]/15 text-[#39FF14]";
  if (status === "rejected") return "bg-red-500/15 text-red-400";
  return "bg-amber-500/15 text-amber-300";
}

export default function VendorsAdminClient() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [mercury, setMercury] = useState<MercurySync | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const { prompt, dialog } = useConfirmDialog();

  async function load(options?: { sync?: boolean }) {
    setLoading(true);
    setError("");
    const sync = options?.sync === false ? "0" : "1";
    const res = await fetch(`/api/admin/vendors?sync=${sync}`, { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load vendors.");
      setLoading(false);
      return;
    }
    setVendors(data.vendors);
    setMercury(data.mercury ?? null);
    setLoading(false);
  }

  useEffect(() => {
    void load({ sync: true });
  }, []);

  const pending = useMemo(
    () => vendors.filter((vendor) => vendor.onboarding_status === "pending"),
    [vendors]
  );
  const decided = useMemo(
    () => vendors.filter((vendor) => vendor.onboarding_status !== "pending"),
    [vendors]
  );

  async function patchVendor(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    setError("");
    const res = await fetch(`/api/admin/vendors/${id}`, {
      method: "PATCH",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    setBusyId(null);
    if (!data.ok) {
      setError(data.error || "Update failed.");
      return;
    }
    await load({ sync: false });
  }

  async function copyLink() {
    await navigator.clipboard.writeText(VENDOR_APPLY_URL);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  async function emailSetupLink() {
    const values = await prompt({
      title: "Email setup link",
      description: "Send the vendor setup packet to a supplier. They can complete it without logging in.",
      confirmLabel: "Send packet",
      fields: [
        { name: "email", label: "Vendor email", defaultValue: inviteEmail },
        { name: "name", label: "Company name (optional)", defaultValue: "" },
      ],
    });
    if (!values?.email) return;
    setError("");
    const res = await fetch("/api/admin/vendors", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "invite", email: values.email, name: values.name }),
    });
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to email the setup link.");
      return;
    }
    setInviteEmail("");
    await load({ sync: true });
  }

  function PacketCard({ vendor }: { vendor: Vendor }) {
    const w9OnFile = Boolean(vendor.w9_received_at);
    const mercuryReady = Boolean(vendor.mercury_remittance_verified_at);
    const canApprove = w9OnFile && mercuryReady;
    const autoSync = Boolean(mercury?.configured && mercury.ok);
    const w9Href = vendor.w9_signed_url || (vendor.w9_storage_path ? `/api/admin/vendors/${vendor.id}?w9=1` : null);
    return (
      <article className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-white">{vendor.name}</h3>
            <p className="text-sm text-gray-400">
              {[vendor.dba_name ? `DBA ${vendor.dba_name}` : null, vendor.contact_name, vendor.email, vendor.phone]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isExceptionVendorPaymentTerms(vendor.payment_terms) ? (
              <span className="rounded-full bg-amber-500/15 px-2 py-1 text-xs font-semibold text-amber-300">
                Exception terms — approval required: {vendor.payment_terms}
              </span>
            ) : null}
            <span className={`rounded-full px-2 py-1 text-xs font-semibold ${statusBadge(vendor.onboarding_status)}`}>
              {vendor.onboarding_status}
            </span>
          </div>
        </div>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div><dt className="text-xs uppercase tracking-wide text-gray-500">Remittance email</dt><dd>{vendor.remit_email || "—"}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-gray-500">Terms / method</dt><dd>{vendor.payment_terms} · {vendorRemittanceMethodLabel(vendor.remittance_method)}</dd></div>
          {isCheckRemittanceMethod(vendor.remittance_method) ? (
            <div className="sm:col-span-2">
              <dt className="text-xs uppercase tracking-wide text-gray-500">Remittance mailing address</dt>
              <dd className="whitespace-pre-line">{vendor.remit_mailing_address || "—"}</dd>
            </div>
          ) : null}
          <div><dt className="text-xs uppercase tracking-wide text-gray-500">Warehouse ZIPs</dt><dd>{vendor.warehouse_zips.join(", ") || "—"}</dd></div>
          <div><dt className="text-xs uppercase tracking-wide text-gray-500">Lead time</dt><dd>{vendor.lead_time_days != null ? `${vendor.lead_time_days} business days` : "—"}</dd></div>
          <div className="sm:col-span-2"><dt className="text-xs uppercase tracking-wide text-gray-500">Products & services supplied</dt><dd>{vendor.product_lines.join(", ") || "—"}</dd></div>
        </dl>
        {vendor.onboarding_status === "pending" ? (
          <p className="text-xs text-amber-300">
            Send Mercury Invite Recipient (with W-9 request checked) to {vendor.remit_email || "the AR email"}, then check both boxes once Mercury confirms.
          </p>
        ) : null}
        {w9Href ? (
          <a href={w9Href} target="_blank" rel="noreferrer" className="text-sm font-semibold text-[#39FF14] underline">
            View uploaded W-9 PDF
          </a>
        ) : (
          <p className="text-sm text-amber-300">W-9 and remittance details arrive through Mercury after Invite Recipient.</p>
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={w9OnFile}
              disabled={busyId === vendor.id}
              onChange={(e) => void patchVendor(vendor.id, { w9_on_file: e.target.checked })}
            />
            W-9 on file (Mercury)
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mercuryReady}
              disabled={busyId === vendor.id}
              onChange={(e) => void patchVendor(vendor.id, { mercury_ready: e.target.checked })}
            />
            Mercury remittance ready
          </label>
        </div>
        {autoSync && !canApprove ? <p className="text-xs text-gray-400">Waiting on Mercury</p> : null}
        {autoSync && canApprove && vendor.onboarding_status === "pending" ? (
          <p className="text-xs font-semibold text-[#39FF14]">W-9 and remittance confirmed in Mercury.</p>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <a
            href={`/admin/pricing?vendor=${encodeURIComponent(vendor.id)}&upload=1`}
            className="inline-flex items-center rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white"
          >
            Upload price sheet
          </a>
          <button
            type="button"
            disabled={!canApprove || busyId === vendor.id}
            onClick={() => void patchVendor(vendor.id, { onboarding_status: "approved" })}
            className="inline-flex items-center gap-1 rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 size={14} /> Approve Vendor
          </button>
          {vendor.onboarding_status !== "rejected" ? (
            <button
              type="button"
              disabled={busyId === vendor.id}
              onClick={() => void patchVendor(vendor.id, { onboarding_status: "rejected" })}
              className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white"
            >
              Reject
            </button>
          ) : (
            <button
              type="button"
              disabled={busyId === vendor.id}
              onClick={() => void patchVendor(vendor.id, { onboarding_status: "pending" })}
              className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white"
            >
              Reopen
            </button>
          )}
        </div>
        {!canApprove ? (
          <p className="text-xs text-amber-300">Approve Vendor stays locked until both W-9 on file (Mercury) and Mercury remittance ready are checked.</p>
        ) : null}
        <PricingMagicLinkPanel
          vendorId={vendor.id}
          vendorName={vendor.name}
          summary={vendor.pricing_magic_link}
          onUpdated={() => load({ sync: false })}
        />
      </article>
    );
  }

  return (
    <div className="text-white pb-20">
      <div className="max-w-6xl mx-auto px-6 lg:px-10 pt-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#39FF14]">Purchasing</p>
            <h1 className="mt-1 text-3xl font-black text-white">Vendors</h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-400">
              Share the setup packet, send Mercury Invite Recipient, verify W-9 and remittance, then approve vendors before emailing a purchase order.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyLink()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black"
            >
              <Copy size={15} /> {copied ? "Copied setup link" : "Copy Shareable Vendor Setup Link"}
            </button>
            <button
              type="button"
              onClick={() => void emailSetupLink()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white"
            >
              <Mail size={15} /> Email Setup Link
            </button>
            <button
              type="button"
              onClick={() => void load({ sync: true })}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        {mercury?.message ? (
          <p
            className={`mt-4 text-xs ${mercury.ok ? "text-gray-400" : "text-amber-300"}`}
            role="status"
          >
            {mercury.message}
          </p>
        ) : null}

        {error && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

        <section className="mt-8 space-y-3">
          <h2 className="text-xl font-black">Pending Approval Queue</h2>
          {loading ? (
            <p className="text-sm text-gray-500">Loading vendors…</p>
          ) : pending.length === 0 ? (
            <p className="rounded-xl border border-white/10 bg-[#111] px-4 py-6 text-sm text-gray-400">
              No pending vendor packets. Copy the shareable setup link when you are ready to onboard a supplier.
            </p>
          ) : (
            pending.map((vendor) =>
              vendor.onboarding_submitted_at ? (
                <PacketCard key={vendor.id} vendor={vendor} />
              ) : (
                <article key={vendor.id} className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
                  <p className="font-semibold">{vendor.name}</p>
                  <p className="text-sm text-gray-400">Invite sent to {vendor.email || "vendor"}. Waiting for the setup packet.</p>
                  <PricingMagicLinkPanel
                    vendorId={vendor.id}
                    vendorName={vendor.name}
                    summary={vendor.pricing_magic_link}
                    onUpdated={() => load({ sync: false })}
                  />
                </article>
              )
            )
          )}
        </section>

        <section className="mt-10">
          <h2 className="text-xl font-black">Approved and decided vendors</h2>
          <div className="mt-3 overflow-x-auto card-dark">
            <table className="min-w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-[#39FF14]">
                <tr>
                  <th className="px-4 py-3">Vendor</th>
                  <th className="px-4 py-3">Contact</th>
                  <th className="px-4 py-3">Terms</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {decided.length === 0 ? (
                  <tr>
                    <td className="px-4 py-8 text-gray-500" colSpan={5}>No approved vendors yet.</td>
                  </tr>
                ) : (
                  decided.map((vendor) => (
                    <tr key={vendor.id} className="border-t border-white/5 align-top">
                      <td className="px-4 py-3 font-semibold">
                        {vendor.name}
                        <div className="text-xs font-normal text-gray-500">{vendor.dba_name || vendor.remit_email || "—"}</div>
                      </td>
                      <td className="px-4 py-3">
                        {vendor.contact_name || "—"}
                        <div className="text-xs text-gray-500">{vendor.email || "No email"}</div>
                      </td>
                      <td className="px-4 py-3">
                        {vendor.payment_terms}
                        {isExceptionVendorPaymentTerms(vendor.payment_terms) ? (
                          <div className="mt-1 inline-flex rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-300">
                            Exception terms — approval required: {vendor.payment_terms}
                          </div>
                        ) : null}
                        <div className="text-xs text-gray-500">{vendorRemittanceMethodLabel(vendor.remittance_method)}</div>
                        {isCheckRemittanceMethod(vendor.remittance_method) && vendor.remit_mailing_address ? (
                          <div className="mt-1 whitespace-pre-line text-xs text-gray-500">{vendor.remit_mailing_address}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-1 text-xs font-semibold ${statusBadge(vendor.onboarding_status)}`}>
                          {vendor.onboarding_status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => void patchVendor(vendor.id, { onboarding_status: "pending" })}
                            className="rounded-md border border-white/15 px-2 py-1 text-xs font-semibold"
                          >
                            Re-verify
                          </button>
                          <a
                            href={`/admin/pricing?vendor=${encodeURIComponent(vendor.id)}&upload=1`}
                            className="rounded-md border border-white/15 px-2 py-1 text-xs font-semibold"
                          >
                            Upload price sheet
                          </a>
                          {vendor.w9_storage_path ? (
                            <a
                              href={vendor.w9_signed_url || `/api/admin/vendors/${vendor.id}?w9=1`}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded-md border border-white/15 px-2 py-1 text-xs font-semibold"
                            >
                              W-9
                            </a>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-10 space-y-3">
          <h2 className="text-xl font-black">Pricing magic links</h2>
          <p className="text-sm text-gray-400">
            Generate a personalized pricing URL for each vendor. They can fill missing SKUs and LTL pallet specs online, or upload a sheet.
          </p>
          {vendors.map((vendor) => (
            <article key={`pricing-${vendor.id}`} className="rounded-xl border border-white/10 bg-[#111] p-4">
              <PricingMagicLinkPanel
                vendorId={vendor.id}
                vendorName={vendor.name}
                summary={vendor.pricing_magic_link}
                onUpdated={() => load({ sync: false })}
              />
            </article>
          ))}
        </section>
      </div>
      {dialog}
    </div>
  );
}
