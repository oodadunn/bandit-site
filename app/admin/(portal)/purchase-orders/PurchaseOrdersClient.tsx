"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Archive,
  Check,
  CheckCircle2,
  Mail,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { useConfirmDialog } from "@/components/ConfirmDialog";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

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

type MercurySync = {
  configured: boolean;
  ok: boolean;
  message: string;
  status: "synced" | "not_configured" | "error";
};

type Vendor = {
  id: string;
  name: string;
  email: string | null;
  payment_terms: string;
  onboarding_status?: "pending" | "approved" | "rejected";
  w9_received_at?: string | null;
  mercury_remittance_verified_at?: string | null;
};

function vendorGate(vendor: Vendor | undefined) {
  if (!vendor) {
    return { approved: false, missing: ["Vendor record"] };
  }
  const missing: string[] = [];
  if (!vendor.w9_received_at) missing.push("Missing W-9");
  if (!vendor.mercury_remittance_verified_at) missing.push("Missing Mercury remittance");
  if (vendor.onboarding_status !== "approved") missing.push("Vendor not approved");
  return { approved: missing.length === 0, missing };
}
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
  sku: "BW-SL-14GV-14F-250",
  quantity: "5",
};

export default function PurchaseOrdersClient() {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [mercury, setMercury] = useState<MercurySync | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [status, setStatus] = useState("");
  const [vendor, setVendor] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formIssues, setFormIssues] = useState<FieldIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const { confirm, prompt, dialog } = useConfirmDialog();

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
    setMercury(data.mercury ?? null);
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
    const confirmed = await confirm({
      title: "Email vendor PO",
      description: `Email ${order.po_number} to ${order.vendor_email || order.vendor_name}?`,
      confirmLabel: "Send PO",
    });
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
    const values = await prompt({
      title: "Schedule Mercury payment",
      description: `Enter the Mercury payment details for ${order.po_number}.`,
      confirmLabel: "Mark scheduled",
      fields: [
        { name: "ref", label: "Mercury payment reference", defaultValue: order.mercury_payment_ref || "" },
        { name: "due", label: "Due date (YYYY-MM-DD)", defaultValue: order.due_date || "", placeholder: "YYYY-MM-DD" },
      ],
    });
    if (!values) return;
    await patchOrder(order.id, {
      status: "scheduled_mercury",
      mercury_payment_ref: values.ref,
      due_date: values.due || order.due_date,
    });
  }

  async function markPaid(order: PurchaseOrder) {
    const values = await prompt({
      title: "Mark PO paid",
      description: `Enter the Mercury payment reference for ${order.po_number}.`,
      confirmLabel: "Mark paid",
      fields: [{ name: "ref", label: "Mercury payment reference", defaultValue: order.mercury_payment_ref || "" }],
    });
    if (!values) return;
    await patchOrder(order.id, { status: "paid", mercury_payment_ref: values.ref });
  }

  async function archiveLink(order: PurchaseOrder) {
    const values = await prompt({
      title: "Save Drive archive link",
      description: "Google Drive archive link (Bandit Wire LLC / 03 - Vendors & Purchasing / Purchase Orders)",
      confirmLabel: "Save link",
      fields: [{ name: "link", label: "Drive link", defaultValue: order.drive_web_view_link || "" }],
    });
    if (!values) return;
    await patchOrder(order.id, { drive_web_view_link: values.link });
  }

  async function createManual(e: React.FormEvent) {
    e.preventDefault();
    const nextIssues: FieldIssue[] = [];
    if (!form.sku.trim()) nextIssues.push({ id: "sku", message: "Enter a SKU", targetId: "admin-po-sku" });
    if (!form.quantity.trim() || !Number.isFinite(Number(form.quantity)) || Number(form.quantity) <= 0) {
      nextIssues.push({ id: "quantity", message: "Enter a quantity greater than 0", targetId: "admin-po-quantity" });
    }
    if (nextIssues.length) {
      setFormIssues(nextIssues);
      setError("");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setFormIssues([]);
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
    <div className="text-white pb-20">
      <div className="max-w-6xl mx-auto px-6 lg:px-10 pt-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#39FF14]">Accounts payable</p>
            <h1 className="mt-1 text-3xl font-black text-white">Vendor purchase orders</h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-400">
              Create draft vendor POs from signed Sales Orders, email the vendor PDF, then track Mercury Bill Pay through paid.
            </p>
            {mercury?.message ? (
              <p className={`mt-2 text-xs ${mercury.ok ? "text-gray-400" : "text-amber-300"}`} role="status">
                {mercury.message}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <a
              href="/admin/orders"
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white"
            >
              Orders
            </a>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white"
            >
              <RefreshCw size={15} /> Refresh
            </button>
            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black"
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
            <div key={label} className="card-dark">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#39FF14]">{label}</p>
              <p className="mt-2 text-2xl font-black text-white">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="input-field w-full text-sm sm:w-auto"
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
            className="input-field w-full text-sm sm:w-auto"
          />
        </div>

        {error && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

        <div className="mt-4 overflow-x-auto card-dark">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[#111]/5 text-xs uppercase tracking-wide text-[#39FF14]">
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
                  <td className="px-4 py-8 text-gray-500" colSpan={7}>
                    Loading purchase orders…
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td className="px-4 py-8 text-gray-500" colSpan={7}>
                    No purchase orders yet. Signed Sales Orders can create draft vendor POs from the Orders screen.
                  </td>
                </tr>
              ) : (
                orders.map((order) => (
                  <tr key={order.id} className="border-t border-white/5 align-top">
                    <td className="px-4 py-3 font-semibold text-white">
                      {order.po_number}
                      <div className="text-xs font-normal text-gray-500">
                        {new Date(order.created_at).toLocaleDateString()}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {order.vendor_name}
                      <div className="text-xs text-gray-500">{order.vendor_email || "No vendor email"}</div>
                      {(() => {
                        const gate = vendorGate(vendors.find((item) => item.id === order.vendor_id) ?? vendors.find((item) => item.name === order.vendor_name));
                        return gate.approved ? (
                          <div className="mt-1 text-[11px] font-semibold text-[#39FF14]">Approved vendor</div>
                        ) : (
                          <div className="mt-1 text-[11px] font-semibold text-amber-300">{gate.missing.join(" · ")}</div>
                        );
                      })()}
                    </td>
                    <td className="px-4 py-3">
                      {order.ship_to.company || order.ship_to.name || "—"}
                      <div className="text-xs text-gray-500">
                        {[order.ship_to.city, order.ship_to.state].filter(Boolean).join(", ")}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {order.payment_terms}
                      <div className="text-xs text-gray-500">{order.due_date || "No due date"}</div>
                    </td>
                    <td className="px-4 py-3 font-semibold">{money(order.total_cents)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded-full bg-[#111]/5 px-2 py-1 text-xs font-semibold text-[#39FF14]">
                        {STATUS_LABEL[order.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {(() => {
                        const vendor = vendors.find((item) => item.id === order.vendor_id) ?? vendors.find((item) => item.name === order.vendor_name);
                        const gate = vendorGate(vendor);
                        const emailDone = order.status !== "draft" && order.status !== "void";
                        const scheduledDone = order.status === "scheduled_mercury" || order.status === "paid";
                        const paidDone = order.status === "paid";
                        const next =
                          order.status === "draft"
                            ? "email"
                            : order.status === "sent"
                              ? "schedule"
                              : order.status === "scheduled_mercury"
                                ? "paid"
                                : null;
                        const stepClass = (kind: "preview" | "email" | "schedule" | "paid", done: boolean) => {
                          if (order.status === "void") return "border-white/10 text-gray-500";
                          if (next === kind) return "bg-[#39FF14] text-black border-[#39FF14]";
                          if (done) return "border-white/15 text-gray-300";
                          return "border-white/10 text-gray-500";
                        };
                        return (
                          <div className="space-y-2">
                            {!gate.approved && order.status === "draft" ? (
                              <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-200">
                                {gate.missing.join(" · ")}.{" "}
                                <a href="/admin/vendors" className="font-semibold underline">Open Vendors</a>
                              </p>
                            ) : null}
                            <div className="flex flex-wrap items-center gap-1.5">
                              <a
                                href={`/api/admin/purchase-orders/${order.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold ${stepClass("preview", false)}`}
                              >
                                Preview PDF
                              </a>
                              <button
                                type="button"
                                disabled={busyId === order.id || order.status === "void" || (order.status === "draft" && !gate.approved)}
                                onClick={() => void sendOrder(order)}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${stepClass("email", emailDone)}`}
                              >
                                {emailDone ? <Check size={12} /> : <Mail size={12} />} Email Vendor PO
                              </button>
                              <button
                                type="button"
                                disabled={busyId === order.id || order.status === "draft" || order.status === "paid" || order.status === "void"}
                                onClick={() => void markScheduled(order)}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${stepClass("schedule", scheduledDone)}`}
                              >
                                {scheduledDone ? <Check size={12} /> : null} Mark Scheduled (Mercury)
                              </button>
                              <button
                                type="button"
                                disabled={busyId === order.id || order.status !== "scheduled_mercury"}
                                onClick={() => void markPaid(order)}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${stepClass("paid", paidDone)}`}
                              >
                                {paidDone ? <Check size={12} /> : <CheckCircle2 size={12} />} Mark Paid
                              </button>
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => void archiveLink(order)}
                                className="inline-flex items-center gap-1 rounded-md border border-white/15 px-2 py-1 text-xs font-semibold text-white"
                              >
                                <Archive size={12} /> Archive link
                              </button>
                              {order.drive_web_view_link && (
                                <a
                                  href={order.drive_web_view_link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="rounded-md px-2 py-1 text-xs font-semibold text-[#39FF14] underline"
                                >
                                  Open Drive
                                </a>
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
          <form onSubmit={(e) => void createManual(e)} className="max-h-[90vh] w-full max-w-2xl overflow-y-auto card-dark p-6" noValidate>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-xl font-black text-white">New manual PO</h2>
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
                  className="input-field mt-1 text-sm"
                >
                  <option value="">Default active vendor</option>
                  {vendorOptions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                      {item.onboarding_status && item.onboarding_status !== "approved" ? ` · ${item.onboarding_status}` : ""}
                    </option>
                  ))}
                </select>
              </label>
              {form.vendor_id ? (
                (() => {
                  const selected = vendorOptions.find((item) => item.id === form.vendor_id);
                  const gate = vendorGate(selected);
                  return gate.approved ? (
                    <p className="text-xs text-[#39FF14] sm:col-span-2">This vendor is approved. Draft POs can be emailed after review.</p>
                  ) : (
                    <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-2 text-xs text-amber-200 sm:col-span-2">
                      Draft PO creation is allowed, but Email Vendor PO stays blocked: {gate.missing.join(" · ")}.{" "}
                      <a href="/admin/vendors" className="font-semibold underline">Open Vendors</a>
                    </p>
                  );
                })()
              ) : null}
              <label className="text-sm">
                Vendor email
                <input
                  value={form.vendor_email}
                  onChange={(e) => setForm((prev) => ({ ...prev, vendor_email: e.target.value }))}
                  className="input-field mt-1 text-sm"
                />
              </label>
              <label className="text-sm">
                SKU
                <input
                  id="admin-po-sku"
                  value={form.sku}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, sku: e.target.value }));
                    setFormIssues((prev) => prev.filter((issue) => issue.id !== "sku"));
                  }}
                  className={fieldControlClass("input-field mt-1 text-sm", formIssues.some((issue) => issue.id === "sku"))}
                  required
                />
                <FieldError message={formIssues.find((issue) => issue.id === "sku")?.message} />
              </label>
              <label className="text-sm">
                Quantity
                <input
                  id="admin-po-quantity"
                  value={form.quantity}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, quantity: e.target.value }));
                    setFormIssues((prev) => prev.filter((issue) => issue.id !== "quantity"));
                  }}
                  className={fieldControlClass("input-field mt-1 text-sm", formIssues.some((issue) => issue.id === "quantity"))}
                  required
                />
                <FieldError message={formIssues.find((issue) => issue.id === "quantity")?.message} />
              </label>
              <label className="text-sm">
                Payment terms
                <select
                  value={form.payment_terms}
                  onChange={(e) => setForm((prev) => ({ ...prev, payment_terms: e.target.value }))}
                  className="input-field mt-1 text-sm"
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
                  className="input-field mt-1 text-sm"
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
                    className="input-field mt-1 text-sm"
                  />
                </label>
              ))}
              <label className="text-sm sm:col-span-2">
                Notes
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm((prev) => ({ ...prev, notes: e.target.value }))}
                  className="input-field mt-1 text-sm"
                  rows={3}
                />
              </label>
            </div>
            {formIssues.length ? <div className="mt-4"><FormErrorSummary issues={formIssues} /></div> : null}
            <button type="submit" className="mt-5 w-full rounded-lg bg-[#39FF14] py-2.5 text-sm font-bold text-black">
              Create draft PO
            </button>
          </form>
        </div>
      )}
      {dialog}
    </div>
  );
}
