"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Mail, RefreshCw } from "lucide-react";

type Item = {
  product_id: string;
  product_name: string;
  quantity: number;
  package_label: string | null;
};

type Order = {
  id: string;
  created_at: string;
  ops_status: string;
  customer_name: string | null;
  company: string | null;
  email: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_zip: string | null;
  receiving_access: string | null;
  customer_notes: string | null;
  vendor_id: string | null;
  vendor_wire_cost_cents: number | null;
  vendor_freight_cost_cents: number | null;
  vendor_delivered_cost_cents: number | null;
  vendor_quote_notes: string | null;
  target_margin_pct: number;
  customer_delivered_total_cents: number | null;
  sales_order_number: string | null;
  sales_order_token: string | null;
  sales_order_signed_at: string | null;
  stripe_invoice_url: string | null;
  vendor_purchase_order_id: string | null;
  carrier_name: string | null;
  pro_bol_number: string | null;
  pickup_date: string | null;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  logistics_notes: string | null;
  items: Item[];
};

type Vendor = { id: string; name: string; email: string | null; contact_name?: string | null };

type VendorRfq = {
  id: string;
  vendor_id: string;
  vendor_name: string;
  vendor_email: string | null;
  vendor_contact_name: string | null;
  status: string;
  wire_cost_cents: number | null;
  freight_cost_cents: number | null;
  delivered_cost_cents: number | null;
  lead_time: string | null;
  notes: string | null;
  landed_cost_cents: number | null;
  suggested_customer_total_cents: number | null;
  gross_margin_cents: number | null;
  gross_margin_pct: number | null;
};

const RFQ_STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  requested: "Requested",
  quoted: "Quoted",
  selected: "Selected",
  declined: "Declined",
};

const STATUS_LABEL: Record<string, string> = {
  quote_requested: "Quote requested",
  vendor_freight_requested: "Vendor freight requested",
  vendor_quoted: "Vendor quoted",
  customer_quoted: "Customer quoted",
  sales_order_signed: "Sales Order signed",
  po_issued: "PO issued",
  paid: "Paid",
  in_transit: "In transit",
  delivered: "Delivered",
  vendor_paid: "Vendor paid",
};

function money(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

export default function OrdersClient() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [summary, setSummary] = useState<Record<string, number> | null>(null);
  const [status, setStatus] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [freightSubject, setFreightSubject] = useState("");
  const [freightBody, setFreightBody] = useState("");
  const [vendorId, setVendorId] = useState("");
  const [selectedVendorIds, setSelectedVendorIds] = useState<string[]>([]);
  const [rfqs, setRfqs] = useState<VendorRfq[]>([]);
  const [rfqDrafts, setRfqDrafts] = useState<Record<string, { wire: string; freight: string; lead: string; notes: string }>>({});
  const [wireCost, setWireCost] = useState("");
  const [freightCost, setFreightCost] = useState("");
  const [deliveredCost, setDeliveredCost] = useState("");
  const [margin, setMargin] = useState("25");
  const [customerTotal, setCustomerTotal] = useState("");
  const [vendorNotes, setVendorNotes] = useState("");
  const [carrier, setCarrier] = useState("");
  const [proBol, setProBol] = useState("");
  const [pickup, setPickup] = useState("");
  const [eta, setEta] = useState("");
  const [deliveredAt, setDeliveredAt] = useState("");
  const [logisticsNotes, setLogisticsNotes] = useState("");

  const selected = useMemo(() => orders.find((order) => order.id === selectedId) ?? orders[0] ?? null, [orders, selectedId]);

  async function load() {
    setLoading(true);
    setError("");
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    const res = await fetch(`/api/admin/orders?${params.toString()}`, { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load orders.");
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
  }, [status]);

  useEffect(() => {
    if (!selected) return;
    setVendorId(selected.vendor_id || vendors[0]?.id || "");
    setSelectedVendorIds(selected.vendor_id ? [selected.vendor_id] : vendors[0]?.id ? [vendors[0].id] : []);
    setWireCost(selected.vendor_wire_cost_cents != null ? String(selected.vendor_wire_cost_cents / 100) : "");
    setFreightCost(selected.vendor_freight_cost_cents != null ? String(selected.vendor_freight_cost_cents / 100) : "");
    setDeliveredCost(selected.vendor_delivered_cost_cents != null ? String(selected.vendor_delivered_cost_cents / 100) : "");
    setMargin(String(selected.target_margin_pct ?? 25));
    setCustomerTotal(selected.customer_delivered_total_cents != null ? String(selected.customer_delivered_total_cents / 100) : "");
    setVendorNotes(selected.vendor_quote_notes || "");
    setCarrier(selected.carrier_name || "");
    setProBol(selected.pro_bol_number || "");
    setPickup(selected.pickup_date || "");
    setEta(selected.estimated_delivery_date || "");
    setDeliveredAt(selected.delivered_at ? selected.delivered_at.slice(0, 10) : "");
    setLogisticsNotes(selected.logistics_notes || "");
    void fetch(`/api/admin/orders/${selected.id}`, { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok) {
          setFreightSubject(data.freightDraft?.subject || "");
          setFreightBody(data.freightDraft?.text || "");
          const nextRfqs = (data.rfqs || []) as VendorRfq[];
          setRfqs(nextRfqs);
          setRfqDrafts(
            Object.fromEntries(
              nextRfqs.map((rfq) => [
                rfq.vendor_id,
                {
                  wire: rfq.wire_cost_cents != null ? String(rfq.wire_cost_cents / 100) : "",
                  freight: rfq.freight_cost_cents != null ? String(rfq.freight_cost_cents / 100) : "",
                  lead: rfq.lead_time || "",
                  notes: rfq.notes || "",
                },
              ])
            )
          );
        }
      })
      .catch(() => undefined);
  }, [selected, vendors]);

  useEffect(() => {
    if (!selected || selectedVendorIds.length !== 1) return;
    const vendorIdForDraft = selectedVendorIds[0];
    void fetch(`/api/admin/orders/${selected.id}?vendor_id=${encodeURIComponent(vendorIdForDraft)}`, {
      credentials: "include",
    })
      .then((res) => res.json())
      .then((data) => {
        if (!data.ok) return;
        setFreightSubject(data.freightDraft?.subject || "");
        setFreightBody(data.freightDraft?.text || "");
        setVendorId(vendorIdForDraft);
      })
      .catch(() => undefined);
  }, [selected, selectedVendorIds]);

  function confirmOutbound(message: string): boolean {
    return window.confirm(message);
  }

  async function runAction(action: string, extra: Record<string, unknown> = {}) {
    if (!selected) return;
    setBusy(true);
    setError("");
    const res = await fetch(`/api/admin/orders/${selected.id}/action`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, vendor_id: vendorId, ...extra }),
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Action failed.");
      return;
    }
    if (data.redirect) {
      window.location.href = data.redirect;
      return;
    }
    await load();
  }

  return (
    <div className="text-white pb-20">
      <div className="max-w-6xl mx-auto px-6 lg:px-10 pt-10">
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#39FF14]">Order to cash</p>
            <h1 className="mt-1 text-3xl font-black text-white">Orders</h1>
            <p className="mt-2 max-w-2xl text-sm text-gray-400">
              Quote intake, vendor freight, signed Sales Orders, Stripe invoices, POs, and delivery updates. Outbound emails wait for your click.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/admin/purchase-orders" className="rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white">
              Purchase orders
            </Link>
            <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white">
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {[
            ["New quotes", summary?.quoteRequested ?? 0],
            ["Awaiting vendor", summary?.awaitingVendor ?? 0],
            ["Customer quote", summary?.awaitingCustomer ?? 0],
            ["Signed / PO", summary?.signedUnpaid ?? 0],
            ["Paid / transit", summary?.inTransit ?? 0],
          ].map(([label, value]) => (
            <div key={String(label)} className="card-dark">
              <p className="text-xs font-semibold uppercase tracking-wide text-[#39FF14]">{label}</p>
              <p className="mt-2 text-2xl font-black text-white">{value}</p>
            </div>
          ))}
        </div>

        <div className="mt-6">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white">
            <option value="">All statuses</option>
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </div>

        {error && <p className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

        <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
          <div className="overflow-hidden card-dark">
            {loading ? (
              <p className="px-4 py-8 text-sm text-gray-500">Loading orders…</p>
            ) : orders.length === 0 ? (
              <p className="px-4 py-8 text-sm text-gray-500">No quote requests yet. New /api/quote submissions land here as quote_requested.</p>
            ) : (
              <ul>
                {orders.map((order) => (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(order.id)}
                      className={`w-full border-t border-white/5 px-4 py-3 text-left ${selected?.id === order.id ? "bg-[#111]/5" : "bg-[#111]"}`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <span className="font-semibold text-white">{order.company || order.customer_name || "Quote"}</span>
                        <span className="rounded-full bg-[#111]/5 px-2 py-1 text-xs font-semibold text-[#39FF14]">{STATUS_LABEL[order.ops_status] || order.ops_status}</span>
                      </div>
                      <p className="mt-1 text-xs text-gray-500">
                        {[order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", ")} · {new Date(order.created_at).toLocaleString()}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selected && (
            <div className="space-y-4">
              <section className="card-dark">
                <h2 className="text-lg font-black text-white">{selected.company || selected.customer_name}</h2>
                <p className="text-sm text-gray-400">{selected.email} · {selected.sales_order_number || "Sales Order not issued yet"}</p>
                <ul className="mt-3 space-y-1 text-sm">
                  {selected.items.map((item) => (
                    <li key={`${item.product_id}-${item.quantity}`}>{item.quantity} × {item.product_name} {item.package_label ? `(${item.package_label})` : ""}</li>
                  ))}
                </ul>
                {selected.sales_order_token && (
                  <a className="mt-3 inline-block text-sm font-semibold text-[#39FF14] underline" href={`/orders/so/${selected.sales_order_token}`} target="_blank" rel="noreferrer">
                    Open customer Sales Order
                  </a>
                )}
              </section>

              <section className="card-dark space-y-3">
                <h3 className="font-black text-white">1. Vendor freight request</h3>
                <p className="text-sm text-gray-400">Select one or more active vendors. Each RFQ asks only for LTL freight cost and lead time.</p>
                <div className="space-y-2">
                  {vendors.map((vendor) => {
                    const checked = selectedVendorIds.includes(vendor.id);
                    return (
                      <label key={vendor.id} className="flex items-start gap-3 rounded-lg border border-white/10 px-3 py-2 text-sm">
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={checked}
                          onChange={() => {
                            setSelectedVendorIds((prev) =>
                              checked ? prev.filter((id) => id !== vendor.id) : [...prev, vendor.id]
                            );
                            if (!checked) setVendorId(vendor.id);
                          }}
                        />
                        <span>
                          <span className="font-semibold text-white">{vendor.name}</span>
                          <span className="block text-xs text-gray-400">
                            {[vendor.contact_name, vendor.email].filter(Boolean).join(" · ") || "No email on file"}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
                {selectedVendorIds.length === 1 && (
                  <>
                    <input className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white" value={freightSubject} onChange={(e) => setFreightSubject(e.target.value)} />
                    <textarea className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white" rows={8} value={freightBody} onChange={(e) => setFreightBody(e.target.value)} />
                  </>
                )}
                <button
                  disabled={busy || selectedVendorIds.length === 0}
                  type="button"
                  onClick={() => {
                    const chosen = vendors.filter((vendor) => selectedVendorIds.includes(vendor.id));
                    const lines = chosen.map((vendor) => `${vendor.name} · ${vendor.email || "no email"}`).join("\n");
                    if (!confirmOutbound(`Send freight-only RFQs to:\n${lines}`)) return;
                    void runAction("send_freight_rfqs", {
                      vendor_ids: selectedVendorIds,
                      vendor_id: selectedVendorIds[0],
                      subject: selectedVendorIds.length === 1 ? freightSubject : undefined,
                      text: selectedVendorIds.length === 1 ? freightBody : undefined,
                    });
                  }}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                >
                  <Mail size={14} /> Send Freight RFQs to Selected Vendors
                </button>
              </section>

              <section className="card-dark space-y-3 overflow-x-auto">
                <h3 className="font-black text-white">Vendor quote comparison</h3>
                {rfqs.length === 0 ? (
                  <p className="text-sm text-gray-400">Send RFQs to compare vendor freight quotes side by side. Existing single-vendor orders still appear here after a vendor is assigned.</p>
                ) : (
                  <div className="space-y-4">
                    {rfqs.map((rfq) => {
                      const draft = rfqDrafts[rfq.vendor_id] || { wire: "", freight: "", lead: "", notes: "" };
                      const wire = Number(draft.wire);
                      const freight = Number(draft.freight);
                      const landed = Number.isFinite(wire) || Number.isFinite(freight)
                        ? Math.round(((Number.isFinite(wire) ? wire : 0) + (Number.isFinite(freight) ? freight : 0)) * 100)
                        : rfq.landed_cost_cents;
                      const suggested = landed != null ? Math.round(landed / 0.75) : rfq.suggested_customer_total_cents;
                      const marginDollars = landed != null && suggested != null ? suggested - landed : rfq.gross_margin_cents;
                      const marginPct = suggested ? Math.round(((marginDollars ?? 0) / suggested) * 1000) / 10 : rfq.gross_margin_pct;
                      return (
                        <div key={rfq.id} className="rounded-lg border border-white/10 p-3 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-semibold text-white">{rfq.vendor_name}</p>
                              <p className="text-xs text-gray-400">{[rfq.vendor_contact_name, rfq.vendor_email].filter(Boolean).join(" · ")}</p>
                            </div>
                            <span className="rounded-full bg-[#111]/5 px-2 py-1 text-xs font-semibold text-[#39FF14]">
                              {RFQ_STATUS_LABEL[rfq.status] || rfq.status}
                            </span>
                          </div>
                          <div className="grid gap-3 sm:grid-cols-2">
                            <label className="text-sm">Wire cost ($)<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={draft.wire} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, wire: e.target.value } }))} /></label>
                            <label className="text-sm">Freight cost ($)<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={draft.freight} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, freight: e.target.value } }))} /></label>
                            <label className="text-sm">Lead time<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={draft.lead} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, lead: e.target.value } }))} /></label>
                            <label className="text-sm">Notes<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={draft.notes} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, notes: e.target.value } }))} /></label>
                          </div>
                          <p className="text-sm text-gray-400">
                            Landed {money(landed)} · Suggested customer total {money(suggested)} · Gross margin {money(marginDollars)}{marginPct != null ? ` / ${marginPct}%` : ""}
                          </p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              disabled={busy}
                              type="button"
                              onClick={() => void runAction("save_rfq_quote", {
                                vendor_id: rfq.vendor_id,
                                vendor_wire_cost: draft.wire,
                                vendor_freight_cost: draft.freight,
                                lead_time: draft.lead,
                                notes: draft.notes,
                              })}
                              className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            >
                              Save Quote
                            </button>
                            <button
                              disabled={busy || landed == null}
                              type="button"
                              onClick={() => {
                                if (!confirmOutbound(`Select ${rfq.vendor_name} as the winning vendor for this order?`)) return;
                                void runAction("select_rfq_winner", { vendor_id: rfq.vendor_id });
                              }}
                              className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                            >
                              Select Winner
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section className="card-dark space-y-3">
                <h3 className="font-black text-white">2. Vendor delivered cost → customer quote</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">Wire cost ($)<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={wireCost} onChange={(e) => setWireCost(e.target.value)} /></label>
                  <label className="text-sm">Freight cost ($)<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={freightCost} onChange={(e) => setFreightCost(e.target.value)} /></label>
                  <label className="text-sm">Or delivered total ($)<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={deliveredCost} onChange={(e) => setDeliveredCost(e.target.value)} /></label>
                  <label className="text-sm">Target margin %<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={margin} onChange={(e) => setMargin(e.target.value)} /></label>
                  <label className="text-sm sm:col-span-2">Customer delivered total override ($)<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={customerTotal} onChange={(e) => setCustomerTotal(e.target.value)} /></label>
                </div>
                <textarea className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white" rows={3} placeholder="Vendor quote notes" value={vendorNotes} onChange={(e) => setVendorNotes(e.target.value)} />
                <p className="text-sm text-gray-400">Customer sees {money(selected.customer_delivered_total_cents)} delivered. Vendor cost stays on this admin screen.</p>
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} type="button" onClick={() => void runAction("record_vendor_quote", {
                    vendor_wire_cost: wireCost,
                    vendor_freight_cost: freightCost,
                    vendor_delivered_cost: deliveredCost,
                    target_margin_pct: margin,
                    customer_delivered_total: customerTotal,
                    vendor_quote_notes: vendorNotes,
                  })} className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">Save vendor quote</button>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      if (!confirmOutbound(`Are you sure you want to send the customer quote and Sales Order link to ${selected.email || "the customer"}?`)) return;
                      void runAction("send_customer_quote");
                    }}
                    className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Email Quote & Sales Order Link to Customer
                  </button>
                </div>
              </section>

              <section className="card-dark space-y-3">
                <h3 className="font-black text-white">3. Payment and vendor PO</h3>
                <p className="text-sm text-gray-400">Signed: {selected.sales_order_signed_at ? new Date(selected.sales_order_signed_at).toLocaleString() : "Waiting for customer signature"}</p>
                {selected.stripe_invoice_url && <a className="text-sm font-semibold text-[#39FF14] underline" href={selected.stripe_invoice_url} target="_blank" rel="noreferrer">Open Stripe invoice</a>}
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      if (!confirmOutbound(`Are you sure you want to send the Stripe invoice to ${selected.email || "the customer"}?`)) return;
                      void runAction("create_invoice");
                    }}
                    className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                  >
                    Create & Send Stripe Invoice (Card / ACH)
                  </button>
                  <button disabled={busy} type="button" onClick={() => void runAction("create_draft_po")} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Create Draft Vendor PO</button>
                  <button disabled={busy} type="button" onClick={() => void runAction("mark_vendor_paid")} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Mark vendor paid</button>
                </div>
              </section>

              <section className="card-dark space-y-3">
                <h3 className="font-black text-white">4. Shipment tracking</h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-sm">Carrier<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={carrier} onChange={(e) => setCarrier(e.target.value)} /></label>
                  <label className="text-sm">PRO / BOL<input className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={proBol} onChange={(e) => setProBol(e.target.value)} /></label>
                  <label className="text-sm">Pickup date<input type="date" className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={pickup} onChange={(e) => setPickup(e.target.value)} /></label>
                  <label className="text-sm">ETA<input type="date" className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={eta} onChange={(e) => setEta(e.target.value)} /></label>
                  <label className="text-sm">Delivered date<input type="date" className="mt-1 w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-white" value={deliveredAt} onChange={(e) => setDeliveredAt(e.target.value)} /></label>
                </div>
                <textarea className="w-full rounded-lg border border-white/15 bg-black/30 px-3 py-2 text-sm text-white" rows={2} value={logisticsNotes} onChange={(e) => setLogisticsNotes(e.target.value)} />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busy} type="button" onClick={() => void runAction("save_logistics", { carrier_name: carrier, pro_bol_number: proBol, pickup_date: pickup, estimated_delivery_date: eta, delivered_at: deliveredAt, logistics_notes: logisticsNotes })} className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">Save tracking</button>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      if (!confirmOutbound(`Are you sure you want to send the shipped update to ${selected.email || "the customer"}?`)) return;
                      void runAction("send_shipped");
                    }}
                    className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Send Shipped Update Email
                  </button>
                  <button
                    disabled={busy}
                    type="button"
                    onClick={() => {
                      if (!confirmOutbound(`Are you sure you want to send the delivered confirmation to ${selected.email || "the customer"}?`)) return;
                      void runAction("send_delivered");
                    }}
                    className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    Send Delivered Confirmation Email
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
