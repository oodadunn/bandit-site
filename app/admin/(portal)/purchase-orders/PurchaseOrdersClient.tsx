"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  CheckCircle2,
  Download,
  Mail,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";

type LineItem = {
  sku: string;
  description: string;
  qty: number;
  unit_type: string;
  vendor_unit_cost_cents: number;
  line_total_cents: number;
  cost_tbd: boolean;
};

type PurchaseOrder = {
  id: string;
  po_number: string;
  vendor_id: string | null;
  vendor_name: string;
  vendor_email: string | null;
  status: "draft" | "sent" | "scheduled_mercury" | "paid" | "void";
  ship_to: {
    name?: string | null;
    company?: string | null;
    city?: string | null;
    state?: string | null;
  };
  line_items: LineItem[];
  subtotal_cents: number;
  freight_cents: number;
  total_cents: number;
  payment_terms: string;
  due_date: string | null;
  mercury_payment_ref: string | null;
  drive_web_view_link: string | null;
  created_at: string;
  notes: string | null;
};

type Vendor = { id: string; name: string; email: string | null; payment_terms: string };
type Summary = {
  draftCount: number;
  openApCount: number;
  openApTotalCents: number;
  scheduledCount: number;
  paidMtdCents: number;
};

const STATUS_LABEL: Record<PurchaseOrder["status"], string> = {
  draft: "Draft",
  sent: "Sent",
  scheduled_mercury: "Scheduled in Mercury",
  paid: "Paid",
  void: "Void",
};

function money(cents: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

const emptyForm = {
  vendor_id: "",
  vendor_email: "",
  payment_terms: "Net 15",
  freight: "",
  notes: "",
  name: "",
  company: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postal_code: "",
  phone: "",
  delivery_notes: "",
  sku: "1414GV250",
  quantity: "5",
};

export default function PurchaseOrdersClient() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [status, setStatus] = useState("");
  const [vendor, setVendor] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (vendor) params.set("vendor", vendor);
    const res = await fetch(`/api/admin/purchase-orders?${params.toString()}`, { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load purchase orders.");
      setLoading(false);
      return;
    }
    setOrders(data.orders);
    setVendors(data.vendors);
    setSummary(data.summary);
    setLoading(false);
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, vendor]);

  const vendorOptions = useMemo(() => vendors, [vendors]);

  async function patchOrder(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    setError("");
    const res = await fetch(`/api/admin/purchase-orders/${id}`, {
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
    await load();
  }

  async function sendOrder(order: PurchaseOrder) {
    const confirmed = window.confirm(`Email ${order.po_number} to ${order.vendor_email || order.vendor_name}?`);
    if (!confirmed) return;
    setBusyId(order.id);
    setError("");
    const res = await fetch(`/api/admin/purchase-orders/${order.id}/send`, {
      method: "POST",
      credentials: "include",
    });
    const data = await res.json();
    setBusyId(null);
    if (!data.ok) {
      setError(data.error || "Unable to email vendor.");
      return;
    }
    await load();
  }

  async function markScheduled(order: PurchaseOrder) {
    const ref = window.prompt("Mercury payment reference", order.mercury_payment_ref || "");
    if (ref == null) return;
    const due = window.prompt("Due date (YYYY-MM-DD)", order.due_date || "");
    if (due == null) return;
    await patchOrder(order.id, {
      status: "scheduled_mercury",
      mercury_payment_ref: ref,
      due_date: due || order.due_date,
    });
  }

  async function markPaid(order: PurchaseOrder) {
    const ref = window.prompt("Mercury payment reference", order.mercury_payment_ref || "");
    if (ref == null) return;
    await patchOrder(order.id, { status: "paid", mercury_payment_ref: ref });
  }

  async function archiveLink(order: PurchaseOrder) {
    const link = window.prompt(
      "Google Drive archive link (Bandit Wire LLC / 03 - Vendors & Purchasing / Purchase Orders)",
      order.drive_web_view_link || ""
    );
    if (link == null) return;
    await patchOrder(order.id, { drive_web_view_link: link });
  }

  async function createManual(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/purchase-orders", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        vendor_id: form.vendor_id || undefined,
        vendor_email: form.vendor_email || undefined,
        payment_terms: form.payment_terms,
        freight_cents: Math.round(Number(form.freight || 0) * 100),
        notes: form.notes || "Manual / phone / quote order.",
        items: [{ sku: form.sku, quantity: Number(form.quantity) }],
        ship_to: {
          name: form.name,
          company: form.company,
          line1: form.line1,
          line2: form.line2,
          city: form.city,
          state: form.state,
          postal_code: form.postal_code,
          phone: form.phone,
          delivery_notes: form.delivery_notes,
          country: "US",
        },
      }),
    });
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to create purchase order.");
      return;
    }
    setShowForm(false);
    setForm(emptyForm);
    await load();
  }

  return (
    <div className="min-h-screen bg-[#F4FBF6] text-slate-900">
      <div className="px-6 py-8 lg:px-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-green-700">Accounts payable</p>
            <h1 className="mt-1 text-3xl font-black text-green-950">Vendor purchase orders</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600">
              Draft POs from paid checkout, email the vendor PDF, then track Mercury Bill Pay through paid.
            </p>
          </div>
          <div className="flex gap-2">
            <a
              href="/admin/orders"
              className="inline-flex items-center gap-2 rounded-lg border border-green-200 bg-white px-3 py-2 text-sm font-semibold text-green-900"
            >
              Orders
            </a>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-2 rounded-lg border border-green-200 bg-white px-3 py-2 text-sm font-semibold text-green-900"
            >
              <RefreshCw size={15} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-green-700 px-3 py-2 text-sm font-semibold text-white"
            >
              <Plus size={15} /> New Manual PO
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            ["Draft POs", String(summary?.draftCount ?? 0)],
            ["Sent / Open AP", money(summary?.openApTotalCents ?? 0)],
            ["Scheduled in Mercury", String(summary?.scheduledCount ?? 0)],
            ["Paid MTD", money(summary?.paidMtdCents ?? 0)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-green-100 bg-white p-4 shadow-sm">
              <p className="text-xs font-semibold uppercase tracking-wide text-green-700">{label}</p>
              <p className="mt-2 text-2xl font-black text-green-950">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-lg border border-green-200 bg-white px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <input
            value={vendor}
            onChange={(e) => setVendor(e.target.value)}
            placeholder="Filter by vendor"
            className="rounded-lg border border-green-200 bg-white px-3 py-2 text-sm"
          />
        </div>

        {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="mt-4 overflow-x-auto rounded-2xl border border-green-100 bg-white shadow-sm">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-green-50 text-xs uppercase tracking-wide text-green-800">
              <tr>
                <th className="px-4 py-3">PO</th>
                <th className="px-4 py-3">Vendor</th>
                <th className="px-4 py-3">Ship to</th>
                <th className="px-4 py-3">Terms / Due</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="px-4 py-8 text-slate-500" colSpan={7}>
                    Loading purchase orders…
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-slate-500" colSpan={7}>
                    No purchase orders yet. Paid Stripe checkouts create drafts automatically.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="border-t border-green-50 align-top">
                    <td className="px-4 py-3 font-semibold text-green-950">
                      {order.po_number}
                      <div className="text-xs font-normal text-slate-500">
                        {new Date(order.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {order.vendor_name}
                      <div className="text-xs text-slate-500">{order.vendor_email || "No vendor email"}</div>
                    </td>
                    <td className="px-4 py-3">
                      {order.ship_to.company || order.ship_to.name || "—"}
                      <div className="text-xs text-slate-500">
                        {[order.ship_to.city, order.ship_to.state].filter(Boolean).join(", ")}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {order.payment_terms}
                      <div className="text-xs text-slate-500">{order.due_date || "No due date"}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold">{money(order.total_cents)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-green-50 px-2 py-1 text-xs font-semibold text-green-800">
                        {STATUS_LABEL[order.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <a
                          href={`/api/admin/purchase-orders/${order.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-green-200 px-2 py-1 text-xs font-semibold text-green-900"
                        >
                          <Download size={12} /> PDF
                        </a>
                        <button
                          type="button"
                          disabled={busyId === order.id || order.status === "void"}
                          onClick={() => void sendOrder(order)}
                          className="inline-flex items-center gap-1 rounded-md border border-green-200 px-2 py-1 text-xs font-semibold text-green-900 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Mail size={12} /> Email vendor
                        </button>
                        <button
                          type="button"
                          disabled={busyId === order.id || order.status === "paid" || order.status === "void"}
                          onClick={() => void markScheduled(order)}
                          className="rounded-md border border-green-200 px-2 py-1 text-xs font-semibold text-green-900 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Mark scheduled
                        </button>
                        <button
                          type="button"
                          disabled={busyId === order.id || order.status === "paid" || order.status === "void"}
                          onClick={() => void markPaid(order)}
                          className="inline-flex items-center gap-1 rounded-md bg-green-700 px-2 py-1 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <CheckCircle2 size={12} /> Mark paid
                        </button>
                        <button
                          type="button"
                          onClick={() => void archiveLink(order)}
                          className="inline-flex items-center gap-1 rounded-md border border-green-200 px-2 py-1 text-xs font-semibold text-green-900"
                        >
                          <Archive size={12} /> Archive link
                        </button>
                        {order.drive_web_view_link && (
                          <a
                            href={order.drive_web_view_link}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded-md px-2 py-1 text-xs font-semibold text-green-700 underline"
                          >
                            Open Drive
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={(e) => void createManual(e)} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black text-green-950">New manual PO</h2>
              <button type="button" onClick={() => setShowForm(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                Vendor
                <select
                  value={form.vendor_id}
                  onChange={(e) => {
                    const selected = vendorOptions.find((item) => item.id === e.target.value);
                    setForm((prev) => ({
                      ...prev,
                      vendor_id: e.target.value,
                      vendor_email: selected?.email || prev.vendor_email,
                      payment_terms: selected?.payment_terms || prev.payment_terms,
                    }));
                  }}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                >
                  <option value="">Default active vendor</option>
                  {vendorOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                Vendor email
                <input
                  value={form.vendor_email}
                  onChange={(e) => setForm((prev) => ({ ...prev, vendor_email: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                />
              </label>
              <label className="text-sm">
                SKU
                <input
                  value={form.sku}
                  onChange={(e) => setForm((prev) => ({ ...prev, sku: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                  required
                />
              </label>
              <label className="text-sm">
                Quantity
                <input
                  value={form.quantity}
                  onChange={(e) => setForm((prev) => ({ ...prev, quantity: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                  required
                />
              </label>
              <label className="text-sm">
                Payment terms
                <select
                  value={form.payment_terms}
                  onChange={(e) => setForm((prev) => ({ ...prev, payment_terms: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                >
                  <option>Net 15</option>
                  <option>Net 30</option>
                  <option>Due on Receipt</option>
                </select>
              </label>
              <label className="text-sm">
                Freight (USD)
                <input
                  value={form.freight}
                  onChange={(e) => setForm((prev) => ({ ...prev, freight: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                />
              </label>
              {(
                [
                  ["name", "Customer name"],
                  ["company", "Company"],
                  ["line1", "Address"],
                  ["city", "City"],
                  ["state", "State"],
                  ["postal_code", "ZIP"],
                  ["phone", "Phone"],
                  ["delivery_notes", "Delivery notes"],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="text-sm">
                  {label}
                  <input
                    value={form[key]}
                    onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                  />
                </label>
              ))}
              <label className="text-sm sm:col-span-2">
                Notes
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-green-200 px-3 py-2"
                  rows={3}
                />
              </label>
            </div>
            <button type="submit" className="mt-5 w-full rounded-lg bg-green-700 py-2.5 text-sm font-bold text-white">
              Create draft PO
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
