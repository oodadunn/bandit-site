"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";
import { formatUsdFromCents } from "@/lib/pricing";
import { vendorFacingSkuLabel } from "@/lib/bandit-sku";
import {
  clearVendorPortalSession,
  readVendorPortalSession,
  vendorPortalAuthHeaders,
} from "@/lib/vendor-portal-session";
import type { VendorPortalPurchaseOrder, VendorPortalView } from "@/lib/vendor-portal-shared";

function TrackingForm({
  order,
  onSaved,
}: {
  order: VendorPortalPurchaseOrder;
  onSaved: (tracking: VendorPortalPurchaseOrder["tracking"]) => void;
}) {
  const [carrier, setCarrier] = useState(order.tracking?.carrier_name || "");
  const [pro, setPro] = useState(order.tracking?.pro_bol_number || "");
  const [trackingUrl, setTrackingUrl] = useState(order.tracking?.tracking_url || "");
  const [shipDate, setShipDate] = useState(order.tracking?.ship_date || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextIssues: FieldIssue[] = [];
    if (!carrier.trim()) {
      nextIssues.push({ id: "carrier", message: "Enter the carrier name", targetId: `vendor-portal-carrier-${order.id}` });
    }
    if (!pro.trim()) {
      nextIssues.push({ id: "pro", message: "Enter the PRO / tracking number", targetId: `vendor-portal-pro-${order.id}` });
    }
    if (trackingUrl.trim() && !/^https?:\/\//i.test(trackingUrl.trim())) {
      nextIssues.push({
        id: "tracking_url",
        message: "Tracking URL must start with http:// or https://",
        targetId: `vendor-portal-url-${order.id}`,
      });
    }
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
    const res = await fetch(`/api/vendor/portal/pos/${encodeURIComponent(order.id)}/tracking`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...vendorPortalAuthHeaders() },
      body: JSON.stringify({
        carrier_name: carrier,
        pro_bol_number: pro,
        tracking_url: trackingUrl,
        ship_date: shipDate,
      }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to save tracking.");
      return;
    }
    onSaved(data.tracking);
    setSaved(true);
  }

  if (!order.tracking) {
    return <p className="text-sm text-[var(--text-secondary)]">Tracking opens after this purchase order is emailed.</p>;
  }
  if (!order.tracking.open) {
    return <p className="text-sm text-[var(--text-secondary)]">{order.tracking.closed_message || "This shipment is closed."}</p>;
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} className="mt-3 grid gap-3 sm:grid-cols-2" noValidate>
      <label className="text-sm" htmlFor={`vendor-portal-carrier-${order.id}`}>
        Carrier
        <input
          id={`vendor-portal-carrier-${order.id}`}
          className={fieldControlClass("input-field mt-1 text-sm", issues.some((issue) => issue.id === "carrier"))}
          value={carrier}
          onChange={(e) => {
            setCarrier(e.target.value);
            setIssues((prev) => prev.filter((issue) => issue.id !== "carrier"));
          }}
          required
        />
        <FieldError message={issues.find((issue) => issue.id === "carrier")?.message} />
      </label>
      <label className="text-sm" htmlFor={`vendor-portal-pro-${order.id}`}>
        PRO / Tracking # / BOL
        <input
          id={`vendor-portal-pro-${order.id}`}
          className={fieldControlClass("input-field mt-1 text-sm", issues.some((issue) => issue.id === "pro"))}
          value={pro}
          onChange={(e) => {
            setPro(e.target.value);
            setIssues((prev) => prev.filter((issue) => issue.id !== "pro"));
          }}
          required
        />
        <FieldError message={issues.find((issue) => issue.id === "pro")?.message} />
      </label>
      <label className="text-sm" htmlFor={`vendor-portal-url-${order.id}`}>
        Tracking URL (optional)
        <input
          id={`vendor-portal-url-${order.id}`}
          className={fieldControlClass("input-field mt-1 text-sm", issues.some((issue) => issue.id === "tracking_url"))}
          value={trackingUrl}
          onChange={(e) => {
            setTrackingUrl(e.target.value);
            setIssues((prev) => prev.filter((issue) => issue.id !== "tracking_url"));
          }}
          placeholder="https://"
        />
        <FieldError message={issues.find((issue) => issue.id === "tracking_url")?.message} />
      </label>
      <label className="text-sm">
        Ship date
        <input className="input-field mt-1 text-sm" type="date" value={shipDate} onChange={(e) => setShipDate(e.target.value)} />
      </label>
      {issues.length ? (
        <div className="sm:col-span-2">
          <FormErrorSummary issues={issues} />
        </div>
      ) : null}
      {error ? <p className="text-sm text-red-400 sm:col-span-2">{error}</p> : null}
      {saved ? <p className="text-sm font-semibold text-[var(--green-accent)] sm:col-span-2">Tracking saved.</p> : null}
      <button type="submit" disabled={busy} className="btn-primary sm:col-span-2 justify-center disabled:opacity-50">
        {busy ? "Saving…" : order.tracking.pro_bol_number ? "Update Tracking" : "Add Tracking"}
      </button>
    </form>
  );
}

export default function VendorPortalClient() {
  const router = useRouter();
  const [portal, setPortal] = useState<VendorPortalView | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const session = readVendorPortalSession();
    if (!session?.access_token) {
      router.replace("/vendor/login");
      return;
    }
    void fetch("/api/vendor/portal", { headers: vendorPortalAuthHeaders() })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (res.status === 401) {
          clearVendorPortalSession();
          router.replace("/vendor/login");
          return;
        }
        if (!data.ok) throw new Error(data.error || "Unable to load the Vendor Portal.");
        setPortal(data.portal);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Unable to load the Vendor Portal."))
      .finally(() => setLoading(false));
  }, [router]);

  async function downloadPdf(order: VendorPortalPurchaseOrder) {
    const res = await fetch(`/api/vendor/portal/pos/${encodeURIComponent(order.id)}/pdf`, {
      headers: vendorPortalAuthHeaders(),
    });
    if (!res.ok) {
      setError("Unable to download this PO PDF.");
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${order.po_number}.pdf`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function signOut() {
    clearVendorPortalSession();
    router.replace("/vendor/login");
  }

  const pending = portal?.vendor.onboarding_status !== "approved";

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/bandit-circle.png" alt="Bandit Wire" width={40} height={40} className="h-10 w-10 rounded-full" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Bandit Wire</p>
              <h1 className="text-xl font-black">Vendor Portal</h1>
            </div>
          </div>
          <button type="button" onClick={signOut} className="text-sm font-semibold text-[var(--text-secondary)]">
            Sign out
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-6 pb-16 space-y-4">
        {loading ? <p className="text-sm text-[var(--text-secondary)]">Loading your Vendor Portal…</p> : null}
        {error ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p> : null}

        {portal ? (
          <>
            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Onboarding status</p>
              <h2 className="mt-1 text-2xl font-black">{pending ? "Pending Approval" : "Approved Vendor"}</h2>
              {pending ? (
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  Complete the secure W-9 and payment email from our banking partner sent to your AR address. Bandit Wire
                  will approve your vendor account after those details are confirmed.
                </p>
              ) : (
                <p className="mt-3 text-sm text-[var(--text-secondary)]">
                  Your vendor account is approved. Purchase orders and shipment updates will appear below.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-4">
              <h2 className="text-xl font-black">Purchase Orders & Shipments</h2>
              {portal.purchase_orders.length === 0 ? (
                <p className="text-sm text-[var(--text-secondary)]">No purchase orders have been sent yet.</p>
              ) : (
                portal.purchase_orders.map((order) => (
                  <article key={order.id} className="rounded-xl border border-[var(--border-default)] p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="font-black">{order.po_number}</h3>
                        <p className="text-sm text-[var(--text-secondary)]">Order date {order.order_date}</p>
                      </div>
                      <p className="text-sm font-semibold">{order.payment_status}</p>
                    </div>
                    <p className="text-sm text-[var(--text-secondary)]">Ship to: {order.ship_to}</p>
                    <ul className="text-sm">
                      {order.line_items.map((item) => (
                        <li key={`${order.id}-${item.sku}`}>
                          {item.quantity} × {item.description} ({vendorFacingSkuLabel(item.sku)}) · {formatUsdFromCents(item.line_total_cents)}
                        </li>
                      ))}
                    </ul>
                    <p className="text-sm font-semibold">Total {formatUsdFromCents(order.total_cents)}</p>
                    <p className="text-sm text-[var(--text-secondary)]">
                      Payment status: {order.payment_status}
                      {order.due_date ? ` · Due ${order.due_date}` : ""}
                    </p>
                    <button type="button" onClick={() => void downloadPdf(order)} className="btn-primary text-sm">
                      Download PO PDF
                    </button>
                    <div>
                      <p className="text-sm font-semibold">Add / Update Tracking (Carrier, PRO/Tracking #, BOL)</p>
                      <TrackingForm
                        order={order}
                        onSaved={(tracking) =>
                          setPortal((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  purchase_orders: prev.purchase_orders.map((row) =>
                                    row.id === order.id ? { ...row, tracking } : row
                                  ),
                                }
                              : prev
                          )
                        }
                      />
                    </div>
                  </article>
                ))
              )}
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
              <h2 className="text-xl font-black">Company Profile</h2>
              <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Company</dt><dd>{portal.vendor.company_name}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">DBA</dt><dd>{portal.vendor.dba_name || "—"}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Contact</dt><dd>{portal.vendor.contact_name || "—"}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Email</dt><dd>{portal.vendor.email || "—"}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Phone</dt><dd>{portal.vendor.phone || "—"}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">AR email</dt><dd>{portal.vendor.remit_email || "—"}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Payment terms</dt><dd>{portal.vendor.payment_terms}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Remittance method</dt><dd>{portal.vendor.remittance_method}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Warehouse ZIPs</dt><dd>{portal.vendor.warehouse_zips.join(", ") || "—"}</dd></div>
                <div><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Lead time</dt><dd>{portal.vendor.lead_time_days != null ? `${portal.vendor.lead_time_days} business days` : "—"}</dd></div>
                <div className="sm:col-span-2"><dt className="text-xs uppercase tracking-wide text-[var(--text-secondary)]">Products & services supplied</dt><dd>{portal.vendor.product_lines.join(", ") || "—"}</dd></div>
              </dl>
            </section>
          </>
        ) : null}
      </main>
    </div>
  );
}
