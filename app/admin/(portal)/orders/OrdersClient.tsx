"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Check, Copy, Mail, RefreshCw, Search } from "lucide-react";
import { useConfirmDialog, type ConfirmDialogOptions } from "@/components/ConfirmDialog";
import {
  defaultTabForOpsStatus,
  orderNextStep,
  salesOrderEsignCopy,
  type WorkspaceTab,
} from "@/lib/order-next-step";
import {
  dollarsToCentsOrNull,
  quoteMathBreakdown,
  type FreightMarkupMode,
} from "@/lib/quote-math";
import { getVendorSku, publicBanditSku } from "@/lib/bandit-sku";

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
  phone: string | null;
  delivery_city: string | null;
  delivery_state: string | null;
  delivery_zip: string | null;
  receiving_access: string | null;
  residential_delivery?: boolean | null;
  limited_access?: boolean | null;
  delivery_appointment?: boolean | null;
  inside_delivery?: boolean | null;
  customer_notes: string | null;
  product_subtotal: number | null;
  vendor_id: string | null;
  vendor_wire_cost_cents: number | null;
  vendor_freight_cost_cents: number | null;
  vendor_delivered_cost_cents: number | null;
  vendor_quote_notes: string | null;
  target_margin_pct: number;
  freight_markup_mode?: FreightMarkupMode | null;
  customer_delivered_total_cents: number | null;
  customer_total_override?: boolean | null;
  customer_quote_sent_at: string | null;
  sales_order_number: string | null;
  sales_order_token: string | null;
  sales_order_signed_at: string | null;
  stripe_invoice_url: string | null;
  stripe_invoice_id?: string | null;
  stripe_payment_intent_id?: string | null;
  stripe_payment_status: string | null;
  stripe_payment_method_type?: string | null;
  paid_at?: string | null;
  vendor_purchase_order_id: string | null;
  carrier_name: string | null;
  pro_bol_number: string | null;
  pickup_date: string | null;
  estimated_delivery_date: string | null;
  delivered_at: string | null;
  logistics_notes: string | null;
  tracking_url?: string | null;
  vendor_tracking_token?: string | null;
  archived_at?: string | null;
  items: Item[];
};

type Activity = {
  id: string;
  created_at: string;
  actor: string;
  action: string;
  detail: string | null;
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
  contact_name?: string | null;
  onboarding_status?: "pending" | "approved" | "rejected";
  w9_received_at?: string | null;
  mercury_remittance_verified_at?: string | null;
};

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
  origin_warehouse: string | null;
  quote_url: string | null;
  landed_cost_cents: number | null;
  suggested_customer_total_cents: number | null;
  gross_margin_cents: number | null;
  gross_margin_pct: number | null;
};

type Priority1Quote = {
  id: string;
  vendor_id: string | null;
  origin_zip: string | null;
  destination_zip: string | null;
  lowest_rate_cents: number | null;
  selected_carrier: string | null;
  transit_days: number | null;
  quote_id: string | null;
  error_message: string | null;
  created_at: string;
};

type StageFilter = "" | "new" | "vendor" | "customer" | "signed" | "paid";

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

const STAGE_FILTERS: Array<{ id: StageFilter; label: string; summaryKey: string; statuses: string[] }> = [
  { id: "new", label: "New Quotes", summaryKey: "quoteRequested", statuses: ["quote_requested"] },
  { id: "vendor", label: "Awaiting Vendor", summaryKey: "awaitingVendor", statuses: ["vendor_freight_requested"] },
  { id: "customer", label: "Customer Quote", summaryKey: "awaitingCustomer", statuses: ["vendor_quoted", "customer_quoted"] },
  { id: "signed", label: "Signed / PO", summaryKey: "signedUnpaid", statuses: ["sales_order_signed", "po_issued"] },
  { id: "paid", label: "Paid / Transit", summaryKey: "inTransit", statuses: ["paid", "in_transit"] },
];

function money(cents: number | null | undefined): string {
  if (cents == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
}

function moneyDollars(amount: number | null | undefined): string {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(amount);
}

function dollarsFromCents(cents: number | null | undefined): string {
  return cents != null ? String(cents / 100) : "";
}

function paymentStatusLabel(order: Order): string {
  if (order.paid_at || order.ops_status === "paid" || order.stripe_payment_status === "paid") {
    return order.stripe_payment_method_type === "us_bank_account" ? "Paid · ACH" : "Paid";
  }
  if (order.stripe_payment_status === "processing" || order.stripe_payment_status === "requires_action") {
    return "ACH Processing";
  }
  return "Unpaid";
}

function liveQuoteMath(input: {
  wire: string;
  freight: string;
  delivered: string;
  margin: string;
  override: string;
  mode: FreightMarkupMode;
}) {
  return quoteMathBreakdown({
    wireCostCents: dollarsToCentsOrNull(input.wire),
    freightCostCents: dollarsToCentsOrNull(input.freight),
    deliveredCostCents: dollarsToCentsOrNull(input.delivered),
    marginPct: Number(input.margin) || 25,
    freightMarkupMode: input.mode,
    overrideCents: dollarsToCentsOrNull(input.override),
  });
}

export default function OrdersClient() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [mercury, setMercury] = useState<MercurySync | null>(null);
  const [summary, setSummary] = useState<Record<string, number> | null>(null);
  const [status, setStatus] = useState("");
  const [stageFilter, setStageFilter] = useState<StageFilter>("");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<WorkspaceTab>("rfqs");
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
  const [freightMarkupMode, setFreightMarkupMode] = useState<FreightMarkupMode>("full_delivered");
  const [customerTotal, setCustomerTotal] = useState("");
  const [vendorNotes, setVendorNotes] = useState("");
  const [carrier, setCarrier] = useState("");
  const [proBol, setProBol] = useState("");
  const [pickup, setPickup] = useState("");
  const [eta, setEta] = useState("");
  const [deliveredAt, setDeliveredAt] = useState("");
  const [logisticsNotes, setLogisticsNotes] = useState("");
  const [trackingUrl, setTrackingUrl] = useState("");
  const [trackingLink, setTrackingLink] = useState("");
  const [activity, setActivity] = useState<Activity[]>([]);
  const [showArchived, setShowArchived] = useState(false);
  const [copiedVendorId, setCopiedVendorId] = useState<string | null>(null);
  const [copiedTracking, setCopiedTracking] = useState(false);
  const [winnerBanner, setWinnerBanner] = useState("");
  const [priority1Configured, setPriority1Configured] = useState(false);
  const [priority1Quotes, setPriority1Quotes] = useState<Priority1Quote[]>([]);
  const { confirm, dialog } = useConfirmDialog();

  const visibleOrders = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const stage = STAGE_FILTERS.find((item) => item.id === stageFilter);
    return orders.filter((order) => {
      if (status && order.ops_status !== status) return false;
      if (stage && !stage.statuses.includes(order.ops_status)) return false;
      if (!needle) return true;
      const haystack = [
        order.company,
        order.customer_name,
        order.email,
        order.delivery_city,
        order.delivery_state,
        order.delivery_zip,
        order.sales_order_number,
        ...order.items.map((item) => `${item.product_id} ${item.product_name}`),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [orders, query, stageFilter, status]);

  const selected = useMemo(
    () => visibleOrders.find((order) => order.id === selectedId) ?? visibleOrders[0] ?? orders.find((order) => order.id === selectedId) ?? null,
    [visibleOrders, orders, selectedId]
  );

  async function load() {
    setLoading(true);
    setError("");
    const res = await fetch(`/api/admin/orders${showArchived ? "?archived=1" : ""}`, { credentials: "include" });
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
    setMercury(data.mercury ?? null);
    setSummary(data.summary);
    setLoading(false);
  }

  useEffect(() => {
    void load();
    // Reload when the archive filter changes. load reads showArchived from closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showArchived]);

  useEffect(() => {
    if (!selected) return;
    setVendorId(selected.vendor_id || vendors[0]?.id || "");
    setSelectedVendorIds(selected.vendor_id ? [selected.vendor_id] : vendors[0]?.id ? [vendors[0].id] : []);
    setWireCost(dollarsFromCents(selected.vendor_wire_cost_cents));
    setFreightCost(dollarsFromCents(selected.vendor_freight_cost_cents));
    setDeliveredCost(dollarsFromCents(selected.vendor_delivered_cost_cents));
    setMargin(String(selected.target_margin_pct ?? 25));
    setFreightMarkupMode(selected.freight_markup_mode === "wire_only" ? "wire_only" : "full_delivered");
    setCustomerTotal(selected.customer_total_override ? dollarsFromCents(selected.customer_delivered_total_cents) : "");
    setVendorNotes(selected.vendor_quote_notes || "");
    setCarrier(selected.carrier_name || "");
    setProBol(selected.pro_bol_number || "");
    setPickup(selected.pickup_date || "");
    setEta(selected.estimated_delivery_date || "");
    setDeliveredAt(selected.delivered_at ? selected.delivered_at.slice(0, 10) : "");
    setLogisticsNotes(selected.logistics_notes || "");
    setTrackingUrl(selected.tracking_url || "");

    const controller = new AbortController();
    let cancelled = false;
    void fetch(`/api/admin/orders/${selected.id}`, { credentials: "include", signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data.ok) return;
        setFreightSubject(data.freightDraft?.subject || "");
        setFreightBody(data.freightDraft?.text || "");
        setTrackingLink(data.trackingLink || "");
        setActivity((data.activity || []) as Activity[]);
        setPriority1Configured(Boolean(data.priority1?.configured));
        setPriority1Quotes((data.priority1?.quotes || []) as Priority1Quote[]);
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
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selected, vendors]);

  const selectedOrderId = selected?.id;
  const selectedOpsStatus = selected?.ops_status;

  useEffect(() => {
    if (!selectedOrderId || !selectedOpsStatus) return;
    setTab(defaultTabForOpsStatus(selectedOpsStatus));
  }, [selectedOrderId, selectedOpsStatus]);

  useEffect(() => {
    setWinnerBanner("");
  }, [selectedOrderId]);

  useEffect(() => {
    if (!selected || selectedVendorIds.length !== 1) return;
    const vendorIdForDraft = selectedVendorIds[0];
    const controller = new AbortController();
    let cancelled = false;
    void fetch(`/api/admin/orders/${selected.id}?vendor_id=${encodeURIComponent(vendorIdForDraft)}`, {
      credentials: "include",
      signal: controller.signal,
    })
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data.ok) return;
        setFreightSubject(data.freightDraft?.subject || "");
        setFreightBody(data.freightDraft?.text || "");
        setVendorId(vendorIdForDraft);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [selected, selectedVendorIds]);

  async function confirmOutbound(options: ConfirmDialogOptions): Promise<boolean> {
    return confirm({
      confirmLabel: "Confirm",
      ...options,
    });
  }

  async function runAction(action: string, extra: Record<string, unknown> = {}): Promise<boolean> {
    if (!selected) return false;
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
      return false;
    }
    if (data.redirect) {
      window.location.href = data.redirect;
      return true;
    }
    await load();
    return true;
  }

  const pricingDirty = Boolean(
    selected &&
      (wireCost !== dollarsFromCents(selected.vendor_wire_cost_cents) ||
        freightCost !== dollarsFromCents(selected.vendor_freight_cost_cents) ||
        deliveredCost !== dollarsFromCents(selected.vendor_delivered_cost_cents) ||
        margin !== String(selected.target_margin_pct ?? 25) ||
        freightMarkupMode !== (selected.freight_markup_mode === "wire_only" ? "wire_only" : "full_delivered") ||
        customerTotal !== (selected.customer_total_override ? dollarsFromCents(selected.customer_delivered_total_cents) : "") ||
        vendorNotes !== (selected.vendor_quote_notes || ""))
  );
  const quoteReadyToSend = Boolean(selected?.customer_delivered_total_cents || selected?.vendor_delivered_cost_cents);
  const nextStep = selected
    ? orderNextStep(selected.ops_status, { vendor_purchase_order_id: selected.vendor_purchase_order_id })
    : null;
  const orderPaid = Boolean(
    selected && (selected.paid_at || selected.ops_status === "paid" || selected.ops_status === "in_transit" || selected.ops_status === "delivered" || selected.ops_status === "vendor_paid" || selected.stripe_payment_status === "paid")
  );
  const selectedVendor = vendors.find((vendor) => vendor.id === (selected?.vendor_id || vendorId)) ?? vendors[0] ?? null;
  const vendorMissing = selectedVendor
    ? [
        selectedVendor.w9_received_at ? null : "Missing W-9",
        selectedVendor.mercury_remittance_verified_at ? null : "Missing Mercury remittance",
        selectedVendor.onboarding_status && selectedVendor.onboarding_status !== "approved" ? "Vendor not approved" : null,
      ].filter(Boolean)
    : [];

  async function savePricingChanges(): Promise<boolean> {
    return runAction("record_vendor_quote", {
      vendor_wire_cost: wireCost,
      vendor_freight_cost: freightCost,
      vendor_delivered_cost: deliveredCost,
      target_margin_pct: margin,
      freight_markup_mode: freightMarkupMode,
      customer_delivered_total: customerTotal,
      vendor_quote_notes: vendorNotes,
    });
  }

  const winningFreight = selected?.vendor_freight_cost_cents ?? rfqs.find((rfq) => rfq.status === "selected")?.freight_cost_cents ?? null;
  const landed = selected?.vendor_delivered_cost_cents ?? null;
  const delivered = selected?.customer_delivered_total_cents ?? null;
  const grossMargin = delivered != null && landed != null ? delivered - landed : null;
  const liveMath = liveQuoteMath({
    wire: wireCost,
    freight: freightCost,
    delivered: deliveredCost,
    margin,
    override: customerTotal,
    mode: freightMarkupMode,
  });
  const destination = selected
    ? [selected.delivery_city, selected.delivery_state, selected.delivery_zip].filter(Boolean).join(", ")
    : "";
  const skuSummary = selected?.items.map((item) => `${item.quantity} × ${publicBanditSku(item.product_id) || item.product_id} · vendor ${getVendorSku(item.product_id, "american-baling") || "—"}`).join(" · ") || "No SKUs";

  const tabMeta: Array<{ id: WorkspaceTab; label: string; done: boolean; count?: number }> = [
    { id: "rfqs", label: "Vendor RFQs & Comparison", done: rfqs.some((rfq) => rfq.status === "selected" || rfq.status === "quoted"), count: rfqs.length },
    { id: "customer", label: "Customer Quote & Sales Order", done: Boolean(selected?.sales_order_signed_at || selected?.customer_delivered_total_cents) },
    { id: "billing", label: "PO & Billing", done: Boolean(selected?.vendor_purchase_order_id || selected?.stripe_invoice_url) },
    { id: "shipping", label: "Shipping & Activity", done: Boolean(selected?.delivered_at || selected?.pro_bol_number) },
  ];

  return (
    <div className="text-white min-h-screen">
      <div className="px-4 lg:px-6 pt-5 pb-6">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#39FF14]">Order to cash</p>
            <h1 className="text-2xl font-black text-white">Orders</h1>
            {mercury?.message ? (
              <p className={`mt-1 text-xs ${mercury.ok ? "text-gray-400" : "text-amber-300"}`} role="status">
                {mercury.message}
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <Link href="/admin/purchase-orders" className="rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white">
              Purchase orders
            </Link>
            <button
              type="button"
              onClick={() => setShowArchived((current) => !current)}
              className="rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white"
            >
              {showArchived ? "Show active orders" : "Show archived"}
            </button>
            <button type="button" onClick={() => void load()} className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111] px-3 py-2 text-sm font-semibold text-white">
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 xl:flex-row xl:items-center">
          <div className="flex flex-wrap gap-2">
            {STAGE_FILTERS.map((stage) => {
              const active = stageFilter === stage.id;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setStageFilter((current) => (current === stage.id ? "" : stage.id))}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold ${
                    active ? "border-[#39FF14] bg-[#39FF14] text-black" : "border-white/15 bg-[#111] text-white"
                  }`}
                >
                  {stage.label}
                  <span className={active ? "text-black/70" : "text-[#39FF14]"}>{summary?.[stage.summaryKey] ?? 0}</span>
                </button>
              );
            })}
          </div>
          <div className="flex flex-1 flex-col gap-2 sm:flex-row">
            <label className="relative flex-1">
              <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search company, email, ZIP, or SKU"
                className="input-field py-2 pl-9 pr-3 text-sm"
              />
            </label>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="input-field w-full text-sm sm:w-auto">
              <option value="">All statuses</option>
              {Object.entries(STATUS_LABEL).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        {error && <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

        <div className="mt-4 grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#111] lg:sticky lg:top-4 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
            {loading ? (
              <p className="px-4 py-8 text-sm text-gray-500">Loading orders…</p>
            ) : visibleOrders.length === 0 ? (
              <p className="px-4 py-8 text-sm text-gray-500">No matching quote requests.</p>
            ) : (
              <ul>
                {visibleOrders.map((order) => (
                  <li key={order.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(order.id)}
                      className={`w-full border-t border-white/5 px-3 py-2.5 text-left ${selected?.id === order.id ? "bg-[#39FF14]/10" : "hover:bg-white/5"}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-semibold text-white">{order.company || order.customer_name || "Quote"}</span>
                        <span className="shrink-0 rounded-full bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-[#39FF14]">
                          {STATUS_LABEL[order.ops_status] || order.ops_status}
                        </span>
                      </div>
                      <p className="mt-1 truncate text-[11px] text-gray-500">
                        {[order.delivery_city, order.delivery_state, order.delivery_zip].filter(Boolean).join(", ")} · {new Date(order.created_at).toLocaleDateString()}
                      </p>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {selected && (
            <div className="min-w-0 space-y-3">
              <section className="sticky top-0 z-10 card-dark p-4 backdrop-blur">
                <div className="flex flex-col gap-3 xl:flex-row xl:items-start xl:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-black text-[var(--text-primary)]">{selected.company || selected.customer_name}</h2>
                      <span className="rounded-full bg-[#39FF14]/15 px-2 py-0.5 text-xs font-semibold text-[#39FF14]">
                        {STATUS_LABEL[selected.ops_status] || selected.ops_status}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {[selected.customer_name, selected.email, selected.phone].filter(Boolean).join(" · ")}
                    </p>
                    <p className="mt-1 text-sm text-[var(--text-secondary)]">
                      {selected.sales_order_number || "Sales Order not issued yet"} · {skuSummary}
                      {destination ? ` · ${destination}` : ""}
                      {selected.receiving_access === "liftgate" ? " · Liftgate" : selected.receiving_access === "commercial_dock" ? " · Dock" : ""}
                      {[
                        selected.residential_delivery ? "residential" : null,
                        selected.limited_access ? "limited access" : null,
                        selected.delivery_appointment ? "appointment" : null,
                        selected.inside_delivery ? "inside delivery" : null,
                      ]
                        .filter(Boolean)
                        .map((label) => ` · ${label}`)
                        .join("")}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ["Wire subtotal", moneyDollars(selected.product_subtotal)],
                      ["Winning freight", money(winningFreight)],
                      ["Delivered total", money(delivered)],
                      ["Gross margin", money(grossMargin)],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-lg border border-white/10 px-3 py-2">
                        <p className="text-[10px] uppercase tracking-wide text-[var(--text-secondary)]">{label}</p>
                        <p className="text-sm font-bold text-[var(--text-primary)]">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
                {nextStep ? (
                  <div className="mt-3 flex flex-col gap-2 rounded-lg border border-[var(--green-border)] bg-[var(--green-bg)] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm font-semibold text-[var(--text-primary)]">{nextStep.message}</p>
                    <button
                      type="button"
                      onClick={() => setTab(nextStep.tab)}
                      className="rounded-lg bg-[#39FF14] px-3 py-1.5 text-xs font-black text-black"
                    >
                      {nextStep.actionLabel}
                    </button>
                  </div>
                ) : null}
                {winnerBanner ? (
                  <p className="mt-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-sm font-semibold text-[#166534]">
                    {winnerBanner}
                  </p>
                ) : null}
              </section>

              <div className="flex flex-wrap gap-2">
                {tabMeta.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${
                      tab === item.id ? "border-[#39FF14] bg-[#39FF14] text-black" : "border-white/15 bg-[#111] text-white"
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${item.done ? "bg-[#39FF14]" : tab === item.id ? "bg-black/40" : "bg-white/25"}`} />
                    {item.label}
                    {item.count != null ? <span className="text-xs opacity-70">{item.count}</span> : null}
                  </button>
                ))}
              </div>

              {tab === "rfqs" && (
                <div className="grid gap-3 xl:grid-cols-2">
                  <section className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
                    <h3 className="font-black text-white">Vendor freight request</h3>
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
                              <span className={`block text-[11px] font-semibold ${vendor.onboarding_status === "approved" ? "text-[#39FF14]" : "text-amber-300"}`}>
                                {vendor.onboarding_status === "approved" ? "Approved for POs" : vendor.onboarding_status || "Approval unknown"}
                              </span>
                            </span>
                          </label>
                        );
                      })}
                    </div>
                    {selectedVendorIds.length === 1 && (
                      <>
                        <input className="input-field text-sm" value={freightSubject} onChange={(e) => setFreightSubject(e.target.value)} />
                        <textarea className="input-field text-sm" rows={8} value={freightBody} onChange={(e) => setFreightBody(e.target.value)} />
                      </>
                    )}
                    {selectedVendorIds.length === 0 ? (
                      <p className="text-xs text-amber-300">Select at least one vendor to send freight RFQs.</p>
                    ) : null}
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => {
                        if (selectedVendorIds.length === 0) {
                          setError("Select at least one vendor to send freight RFQs.");
                          return;
                        }
                        const chosen = vendors.filter((vendor) => selectedVendorIds.includes(vendor.id));
                        const lines = chosen.map((vendor) => `${vendor.name} · ${vendor.email || "no email"}`).join("\n");
                        void (async () => {
                          if (!(await confirmOutbound({
                            title: "Send freight RFQs",
                            description: `Send freight-only RFQs to:\n${lines}`,
                            confirmLabel: "Send RFQs",
                          }))) return;
                          void runAction("send_freight_rfqs", {
                            vendor_ids: selectedVendorIds,
                            vendor_id: selectedVendorIds[0],
                            subject: selectedVendorIds.length === 1 ? freightSubject : undefined,
                            text: selectedVendorIds.length === 1 ? freightBody : undefined,
                          });
                        })();
                      }}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                    >
                      <Mail size={14} /> Send Freight RFQs to Selected Vendors
                    </button>
                  </section>

                  <section className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3 overflow-x-auto">
                    <h3 className="font-black text-white">Vendor RFQs & Comparison</h3>
                    {rfqs.length === 0 ? (
                      <p className="text-sm text-gray-400">Send RFQs to compare vendor freight quotes side by side. Existing single-vendor orders still appear here after a vendor is assigned.</p>
                    ) : (
                      <div className="space-y-4">
                        {rfqs.map((rfq) => {
                          const draft = rfqDrafts[rfq.vendor_id] || { wire: "", freight: "", lead: "", notes: "" };
                          const wire = Number(draft.wire);
                          const freight = Number(draft.freight);
                          const rfqMath = liveQuoteMath({
                            wire: draft.wire || dollarsFromCents(rfq.wire_cost_cents),
                            freight: draft.freight || dollarsFromCents(rfq.freight_cost_cents),
                            delivered: "",
                            margin: String(selected.target_margin_pct ?? 25),
                            override: "",
                            mode: freightMarkupMode,
                          });
                          const rfqLanded = rfqMath?.landedCostCents ?? rfq.landed_cost_cents;
                          const suggested = rfqMath?.calculatedCustomerTotalCents ?? rfq.suggested_customer_total_cents;
                          const marginDollars = rfqMath?.grossProfitCents ?? rfq.gross_margin_cents;
                          const marginPct = rfqMath?.grossMarginPct ?? rfq.gross_margin_pct;
                          return (
                            <div key={rfq.id} className="rounded-lg border border-white/10 p-3 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-semibold text-white">{rfq.vendor_name}</p>
                                  <p className="text-xs text-gray-400">{[rfq.vendor_contact_name, rfq.vendor_email].filter(Boolean).join(" · ")}</p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  {rfq.quote_url ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        void navigator.clipboard.writeText(rfq.quote_url || "").then(() => {
                                          setCopiedVendorId(rfq.vendor_id);
                                          window.setTimeout(() => setCopiedVendorId((current) => (current === rfq.vendor_id ? null : current)), 2000);
                                        });
                                      }}
                                      className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2 py-1 text-xs font-semibold text-white"
                                    >
                                      <Copy size={12} />
                                      {copiedVendorId === rfq.vendor_id ? "Copied" : "Copy quote link"}
                                    </button>
                                  ) : null}
                                  <span className="rounded-full bg-white/5 px-2 py-1 text-xs font-semibold text-[#39FF14]">
                                    {RFQ_STATUS_LABEL[rfq.status] || rfq.status}
                                  </span>
                                </div>
                              </div>
                              {rfq.origin_warehouse ? (
                                <p className="text-xs text-gray-400">Origin warehouse: {rfq.origin_warehouse}</p>
                              ) : null}
                              <div className="grid gap-3 sm:grid-cols-2">
                                <label className="text-sm">Wire cost ($)<input className="input-field mt-1 text-sm" value={draft.wire} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, wire: e.target.value } }))} /></label>
                                <label className="text-sm">Freight cost ($)<input className="input-field mt-1 text-sm" value={draft.freight} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, freight: e.target.value } }))} /></label>
                                <label className="text-sm">Lead time<input className="input-field mt-1 text-sm" value={draft.lead} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, lead: e.target.value } }))} /></label>
                                <label className="text-sm">Notes<input className="input-field mt-1 text-sm" value={draft.notes} onChange={(e) => setRfqDrafts((prev) => ({ ...prev, [rfq.vendor_id]: { ...draft, notes: e.target.value } }))} /></label>
                              </div>
                              <div className="space-y-1 rounded-lg border border-[var(--border-default)] bg-[var(--bg-secondary)] px-3 py-2 text-sm text-[var(--text-primary)]">
                                <p>Wire wholesale cost: {money(rfqMath?.wireCostCents ?? rfq.wire_cost_cents)} → Wire retail (@ {selected.target_margin_pct ?? 25}% GM): {money(rfqMath?.wireRetailCents)}</p>
                                <p>LTL freight cost: {money(rfqMath?.freightCostCents ?? rfq.freight_cost_cents)} → Freight in quote ({rfqMath?.freightQuoteLabel || (freightMarkupMode === "wire_only" ? "Pass-through at cost" : `@ ${selected.target_margin_pct ?? 25}% GM`)}): {money(rfqMath?.freightInQuoteCents)}</p>
                                <p>Total landed vendor cost: {money(rfqLanded)} (wire + freight)</p>
                                <p>Calculated customer delivered total: {money(suggested)}</p>
                                <p>Effective gross profit &amp; margin: {money(marginDollars)}{marginPct != null ? ` (${marginPct}%)` : ""}</p>
                              </div>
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
                                {rfq.status === "selected" ? (
                                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-default)] bg-[var(--bg-secondary)] px-3 py-2 text-sm font-semibold text-[var(--text-secondary)]">
                                    <Check size={14} /> Selected Winner
                                  </span>
                                ) : (
                                  <button
                                    disabled={busy || rfqLanded == null}
                                    type="button"
                                    onClick={() => {
                                      void (async () => {
                                        const ok = await confirmOutbound({
                                          title: "Confirm Winning Vendor",
                                          description: `${rfq.vendor_name}${rfq.vendor_email ? ` · ${rfq.vendor_email}` : ""}`,
                                          confirmLabel: "Confirm Winning Vendor",
                                          children: (
                                            <div className="space-y-3">
                                              <dl className="grid grid-cols-2 gap-2 text-sm">
                                                {[
                                                  ["Wire cost", money(Number.isFinite(wire) ? Math.round(wire * 100) : rfq.wire_cost_cents)],
                                                  ["LTL freight", money(Number.isFinite(freight) ? Math.round(freight * 100) : rfq.freight_cost_cents)],
                                                  ["Landed cost", money(rfqLanded)],
                                                  ["Suggested customer total", money(suggested)],
                                                  ["Gross margin", `${money(marginDollars)}${marginPct != null ? ` / ${marginPct}%` : ""}`],
                                                  ...(draft.lead || rfq.lead_time ? [["Lead time", draft.lead || rfq.lead_time || "—"]] : []),
                                                ].map(([label, value]) => (
                                                  <div key={label} className="rounded-lg border border-[#E5E7EB] bg-[#F9FAFB] px-3 py-2">
                                                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-[#6B7280]">{label}</dt>
                                                    <dd className="mt-0.5 font-bold text-[#111827]">{value}</dd>
                                                  </div>
                                                ))}
                                              </dl>
                                              <p className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-sm leading-relaxed text-[#166534]">
                                                What happens next: selecting this vendor marks them as the winning vendor and pre-fills the Customer Quote & Sales Order tab. This does not email the customer or issue a vendor PO yet.
                                              </p>
                                            </div>
                                          ),
                                        });
                                        if (!ok) return;
                                        const succeeded = await runAction("select_rfq_winner", { vendor_id: rfq.vendor_id });
                                        if (!succeeded) return;
                                        setWinnerBanner(
                                          `Winning vendor set to ${rfq.vendor_name} (${money(rfqLanded)} landed). Next step: review the delivered total below and email the Quote & Sales Order to the customer.`
                                        );
                                        setTab("customer");
                                      })();
                                    }}
                                    className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                                  >
                                    Select Winner
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {tab === "rfqs" && selected && (
                <section className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-black text-white">Priority1 shadow freight</h3>
                      <p className="text-sm text-gray-400">
                        Compare Priority1 LTL rates against vendor freight quotes. Live storefront quoting stays off until the API key is configured and mill pallet specs are verified.
                      </p>
                    </div>
                    <button
                      disabled={busy || !priority1Configured}
                      type="button"
                      onClick={() => {
                        void (async () => {
                          const succeeded = await runAction("run_priority1_shadow_quote", { vendor_id: selected.vendor_id });
                          if (!succeeded || !selected) return;
                          const res = await fetch(`/api/admin/orders/${selected.id}`, { credentials: "include" });
                          const data = await res.json();
                          if (data.ok) {
                            setPriority1Configured(Boolean(data.priority1?.configured));
                            setPriority1Quotes((data.priority1?.quotes || []) as Priority1Quote[]);
                          }
                        })();
                      }}
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Run shadow quote
                    </button>
                  </div>
                  {!priority1Configured ? (
                    <p className="text-sm text-amber-300">Priority1 quoting is disabled until PRIORITY1_API_KEY is configured.</p>
                  ) : null}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border border-white/10 px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-gray-500">Vendor freight</p>
                      <p className="text-sm font-bold text-white">{money(winningFreight)}</p>
                    </div>
                    <div className="rounded-lg border border-white/10 px-3 py-2">
                      <p className="text-[10px] uppercase tracking-wide text-gray-500">Lowest Priority1 rate</p>
                      <p className="text-sm font-bold text-white">
                        {money(priority1Quotes.find((quote) => quote.lowest_rate_cents != null)?.lowest_rate_cents ?? null)}
                      </p>
                    </div>
                  </div>
                  {priority1Quotes.length ? (
                    <div className="space-y-2">
                      {priority1Quotes.map((quote) => (
                        <div key={quote.id} className="rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300">
                          <p className="font-semibold text-white">
                            {quote.selected_carrier || "No carrier"} · {money(quote.lowest_rate_cents)}
                          </p>
                          <p className="text-xs text-gray-400">
                            {[
                              quote.origin_zip ? `Origin ${quote.origin_zip}` : null,
                              quote.destination_zip ? `Dest ${quote.destination_zip}` : null,
                              quote.transit_days != null ? `${quote.transit_days} transit days` : null,
                              quote.quote_id ? `Quote ${quote.quote_id}` : null,
                            ]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                          {quote.error_message ? <p className="mt-1 text-xs text-amber-300">{quote.error_message}</p> : null}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-500">No Priority1 shadow quotes logged for this order yet.</p>
                  )}
                </section>
              )}

              {tab === "customer" && (
                <section className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
                  <h3 className="font-black text-white">Customer quote and Sales Order</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm">Wire cost ($)<input className="input-field mt-1 text-sm" value={wireCost} onChange={(e) => setWireCost(e.target.value)} /></label>
                    <label className="text-sm">Freight cost ($)<input className="input-field mt-1 text-sm" value={freightCost} onChange={(e) => setFreightCost(e.target.value)} /></label>
                    <label className="text-sm">Or delivered total ($)<input className="input-field mt-1 text-sm" value={deliveredCost} onChange={(e) => setDeliveredCost(e.target.value)} /></label>
                    <label className="text-sm">Target margin %<input className="input-field mt-1 text-sm" value={margin} onChange={(e) => setMargin(e.target.value)} /></label>
                  </div>
                  <fieldset className="space-y-2 rounded-lg border border-white/10 p-3">
                    <legend className="px-1 text-sm font-semibold text-white">Freight pricing</legend>
                    <label className="flex items-start gap-2 text-sm text-[var(--text-primary)]">
                      <input
                        className="mt-1"
                        type="radio"
                        name="freight-markup-mode"
                        checked={freightMarkupMode === "full_delivered"}
                        onChange={() => setFreightMarkupMode("full_delivered")}
                      />
                      <span>25% gross margin on full delivered cost (wire + freight)</span>
                    </label>
                    <label className="flex items-start gap-2 text-sm text-[var(--text-primary)]">
                      <input
                        className="mt-1"
                        type="radio"
                        name="freight-markup-mode"
                        checked={freightMarkupMode === "wire_only"}
                        onChange={() => setFreightMarkupMode("wire_only")}
                      />
                      <span>25% gross margin on wire only (freight pass-through at cost)</span>
                    </label>
                  </fieldset>
                  {liveMath ? (
                    <div className="space-y-1 rounded-lg border border-[var(--green-border)] bg-[var(--bg-secondary)] px-3 py-3 text-sm text-[var(--text-primary)]">
                      <p className="font-black text-[var(--text-primary)]">Line-by-Line Math Breakdown</p>
                      <p>Wire wholesale cost: {money(liveMath.wireCostCents)} → Wire retail (@ {liveMath.marginPct}% GM): {money(liveMath.wireRetailCents)}</p>
                      <p>LTL freight cost: {money(liveMath.freightCostCents)} → Freight in quote ({liveMath.freightQuoteLabel}): {money(liveMath.freightInQuoteCents)}</p>
                      <p>Total landed vendor cost: {money(liveMath.landedCostCents)} (wire + freight)</p>
                      <p>Calculated customer delivered total: {money(liveMath.calculatedCustomerTotalCents)}</p>
                      <p>Effective gross profit &amp; margin: {money(liveMath.grossProfitCents)} ({liveMath.grossMarginPct}%)</p>
                      {liveMath.overrideActive ? (
                        <p className="font-semibold text-[#39FF14]">
                          Manual override active: {money(liveMath.overrideCents)}. Effective gross profit {money(liveMath.grossProfitCents)} ({liveMath.grossMarginPct}%).
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-sm text-gray-400">Enter wire and freight cost to see the line-by-line math breakdown.</p>
                  )}
                  <label className="text-sm sm:col-span-2">
                    Customer delivered total override ($)
                    <input
                      className="input-field mt-1 text-sm"
                      value={customerTotal}
                      onChange={(e) => setCustomerTotal(e.target.value)}
                      placeholder={
                        liveMath
                          ? `Optional — defaults to ${money(liveMath.calculatedCustomerTotalCents)}`
                          : "Optional — defaults to the calculated delivered total"
                      }
                    />
                  </label>
                  {customerTotal ? (
                    <button type="button" className="text-sm font-semibold text-[#39FF14] underline" onClick={() => setCustomerTotal("")}>
                      Clear override
                    </button>
                  ) : null}
                  <label className="block text-sm font-semibold text-[var(--text-primary)]">
                    Internal vendor & pricing notes (never shown to customer)
                    <textarea className="input-field mt-1 text-sm" rows={3} placeholder="Internal notes for this vendor quote" value={vendorNotes} onChange={(e) => setVendorNotes(e.target.value)} />
                  </label>
                  <p className="text-sm text-gray-400">Customer sees {money(selected.customer_delivered_total_cents)} delivered. Vendor cost stays on this admin screen.</p>
                  <p className="text-sm text-gray-400">{salesOrderEsignCopy(selected)}</p>
                  {selected.sales_order_token && (
                    <a className="inline-block text-sm font-semibold text-[#39FF14] underline" href={`/orders/so/${selected.sales_order_token}`} target="_blank" rel="noreferrer">
                      Open customer Sales Order
                    </a>
                  )}
                  {pricingDirty ? <p className="text-xs font-semibold text-[var(--text-secondary)]">Unsaved changes</p> : null}
                  <div className="flex flex-wrap gap-2">
                    {!quoteReadyToSend ? (
                      <p className="text-xs text-amber-300">Enter vendor costs or a delivered total before emailing the quote.</p>
                    ) : null}
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => {
                        if (!quoteReadyToSend) {
                          setError("Enter vendor costs or a delivered total before emailing the quote.");
                          return;
                        }
                        void (async () => {
                          const customerLabel = [selected.customer_name, selected.company].filter(Boolean).join(" · ") || "the customer";
                          if (!(await confirmOutbound({
                            title: "Email Quote & Sales Order",
                            description: `Email the delivered quote and e-sign Sales Order link to ${customerLabel}${selected.email ? ` (${selected.email})` : ""}.`,
                            confirmLabel: "Email Quote & Sales Order Link to Customer",
                            children: (
                              <div className="space-y-2 text-sm text-[#111827]">
                                <p><span className="font-semibold">Customer:</span> {customerLabel}</p>
                                <p><span className="font-semibold">Email:</span> {selected.email || "No email on file"}</p>
                                <p><span className="font-semibold">Delivered total:</span> {money(selected.customer_delivered_total_cents)}</p>
                                <p className="rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-[#166534]">
                                  This emails the delivered quote and the e-sign Sales Order link. It does not issue a vendor PO.
                                </p>
                              </div>
                            ),
                          }))) return;
                          if (pricingDirty) {
                            const saved = await savePricingChanges();
                            if (!saved) return;
                          }
                          void runAction("send_customer_quote");
                        })();
                      }}
                      className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                    >
                      Email Quote & Sales Order Link to Customer
                    </button>
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => void savePricingChanges()}
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Save pricing changes
                    </button>
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => {
                        void (async () => {
                          const paid = Boolean(selected.paid_at || selected.ops_status === "paid" || selected.stripe_payment_status === "paid");
                          if (!(await confirmOutbound({
                            title: "Revise / Void & Re-issue",
                            description: paid
                              ? "This Sales Order is already paid. Voiding it is blocked until a refund is handled."
                              : "Void the current Sales Order signature and quote send so you can update pricing and re-send the Sales Order link.",
                            confirmLabel: paid ? "Cannot void paid order" : "Void and re-issue",
                          }))) return;
                          if (paid) return;
                          void runAction("revise_sales_order", { reason: "Admin revised Sales Order for re-issue." });
                        })();
                      }}
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Revise / Void & Re-issue
                    </button>
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => void runAction(selected.archived_at ? "unarchive_order" : "archive_order")}
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      {selected.archived_at ? "Unarchive" : "Archive"}
                    </button>
                  </div>
                </section>
              )}

              {tab === "billing" && (
                <section className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
                  <h3 className="font-black text-white">PO and billing</h3>
                  <p className="text-sm text-gray-400">{salesOrderEsignCopy(selected)}</p>
                  <p className="text-sm text-gray-400">Payment: {paymentStatusLabel(selected)}</p>
                  <p className="text-sm text-gray-400">Vendor PO: {selected.vendor_purchase_order_id || "Not created"}</p>
                  {selectedVendor ? (
                    vendorMissing.length ? (
                      <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                        {selectedVendor.name}: {vendorMissing.join(" · ")}. Draft POs can still be created for quoting, but Email Vendor PO stays blocked until approval.{" "}
                        <a href="/admin/vendors" className="font-semibold underline">Open Vendors</a>
                      </p>
                    ) : (
                      <p className="text-sm font-semibold text-[#39FF14]">{selectedVendor.name} is approved for vendor POs.</p>
                    )
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white"
                      onClick={() => {
                        void (async () => {
                          let link = trackingLink;
                          if (!link) {
                            const ok = await runAction("ensure_tracking_link");
                            if (!ok) return;
                            const detail = await fetch(`/api/admin/orders/${selected.id}`, { credentials: "include" }).then((res) => res.json());
                            link = detail.trackingLink || "";
                            setTrackingLink(link);
                          }
                          if (!link) return;
                          await navigator.clipboard.writeText(link);
                          setCopiedTracking(true);
                          window.setTimeout(() => setCopiedTracking(false), 2000);
                        })();
                      }}
                    >
                      {copiedTracking ? "Copied tracking link" : "Copy vendor tracking link"}
                    </button>
                    {trackingLink ? <span className="break-all text-xs text-gray-400">{trackingLink}</span> : null}
                  </div>
                  {selected.stripe_invoice_url && <a className="text-sm font-semibold text-[#39FF14] underline" href={selected.stripe_invoice_url} target="_blank" rel="noreferrer">Open Stripe invoice</a>}
                  <div className="flex flex-wrap gap-2">
                    {orderPaid ? (
                      <div className="rounded-lg border border-[#39FF14]/30 bg-[#39FF14]/10 px-3 py-2 text-sm">
                        <p className="font-semibold text-[#39FF14]">Paid</p>
                        <p className="text-xs text-gray-300">
                          {money(selected.customer_delivered_total_cents)} · {paymentStatusLabel(selected)}
                          {selected.stripe_payment_intent_id || selected.stripe_invoice_id
                            ? ` · ${selected.stripe_payment_intent_id || selected.stripe_invoice_id}`
                            : ""}
                        </p>
                      </div>
                    ) : (
                      <button
                        disabled={busy}
                        type="button"
                        onClick={() => {
                          void (async () => {
                            if (!(await confirmOutbound({
                              title: "Send Stripe invoice",
                              description: `Create and send the Stripe invoice to ${selected.email || "the customer"}?`,
                              confirmLabel: "Send invoice",
                            }))) return;
                            void runAction("create_invoice");
                          })();
                        }}
                        className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50"
                      >
                        Create & Send Stripe Invoice (Card / ACH)
                      </button>
                    )}
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => void runAction("create_draft_po")}
                      className={`rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${
                        orderPaid && !selected.vendor_purchase_order_id
                          ? "bg-[#39FF14] text-black"
                          : "border border-white/15 text-white"
                      }`}
                    >
                      Create Draft Vendor PO
                    </button>
                    <button disabled={busy} type="button" onClick={() => void runAction("mark_vendor_paid")} className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">Mark vendor paid</button>
                  </div>
                </section>
              )}

              {tab === "shipping" && (
                <section className="rounded-xl border border-white/10 bg-[#111] p-4 space-y-3">
                  <h3 className="font-black text-white">Shipping and activity</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="text-sm">Carrier<input className="input-field mt-1 text-sm" value={carrier} onChange={(e) => setCarrier(e.target.value)} /></label>
                    <label className="text-sm">PRO / BOL<input className="input-field mt-1 text-sm" value={proBol} onChange={(e) => setProBol(e.target.value)} /></label>
                    <label className="text-sm sm:col-span-2">Tracking URL<input className="input-field mt-1 text-sm" value={trackingUrl} onChange={(e) => setTrackingUrl(e.target.value)} placeholder="https://" /></label>
                    <label className="text-sm">Pickup date<input type="date" className="input-field mt-1 text-sm" value={pickup} onChange={(e) => setPickup(e.target.value)} /></label>
                    <label className="text-sm">ETA<input type="date" className="input-field mt-1 text-sm" value={eta} onChange={(e) => setEta(e.target.value)} /></label>
                    <label className="text-sm">Delivered date<input type="date" className="input-field mt-1 text-sm" value={deliveredAt} onChange={(e) => setDeliveredAt(e.target.value)} /></label>
                  </div>
                  <textarea className="input-field text-sm" rows={2} value={logisticsNotes} onChange={(e) => setLogisticsNotes(e.target.value)} />
                  {selected.customer_notes && <p className="text-sm text-gray-400">Customer notes: {selected.customer_notes}</p>}
                  {activity.length ? (
                    <div className="space-y-2 rounded-lg border border-white/10 p-3">
                      <p className="text-sm font-semibold text-[var(--text-primary)]">Order activity</p>
                      {activity.slice(0, 8).map((entry) => (
                        <p key={entry.id} className="text-xs text-[var(--text-secondary)]">
                          {new Date(entry.created_at).toLocaleString()} · {entry.actor} · {entry.action}
                          {entry.detail ? ` — ${entry.detail}` : ""}
                        </p>
                      ))}
                    </div>
                  ) : null}
                  <div className="flex flex-wrap gap-2">
                    <button disabled={busy} type="button" onClick={() => void runAction("save_logistics", { carrier_name: carrier, pro_bol_number: proBol, pickup_date: pickup, estimated_delivery_date: eta, delivered_at: deliveredAt, logistics_notes: logisticsNotes, tracking_url: trackingUrl })} className="rounded-lg bg-[#39FF14] px-3 py-2 text-sm font-semibold text-black disabled:opacity-50">Save tracking</button>
                    <button
                      type="button"
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white"
                      onClick={() => {
                        void (async () => {
                          let link = trackingLink;
                          if (!link) {
                            const ok = await runAction("ensure_tracking_link");
                            if (!ok) return;
                            const detail = await fetch(`/api/admin/orders/${selected.id}`, { credentials: "include" }).then((res) => res.json());
                            link = detail.trackingLink || "";
                            setTrackingLink(link);
                          }
                          if (!link) return;
                          await navigator.clipboard.writeText(link);
                          setCopiedTracking(true);
                          window.setTimeout(() => setCopiedTracking(false), 2000);
                        })();
                      }}
                    >
                      {copiedTracking ? "Copied tracking link" : "Copy vendor tracking link"}
                    </button>
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => {
                        void (async () => {
                          if (!(await confirmOutbound({
                            title: "Send shipped update",
                            description: `Email the shipped update to ${selected.email || "the customer"}?`,
                            confirmLabel: "Send update",
                          }))) return;
                          void runAction("send_shipped");
                        })();
                      }}
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Send Shipped Update Email
                    </button>
                    <button
                      disabled={busy}
                      type="button"
                      onClick={() => {
                        void (async () => {
                          if (!(await confirmOutbound({
                            title: "Send delivered confirmation",
                            description: `Email the delivered confirmation to ${selected.email || "the customer"}?`,
                            confirmLabel: "Send confirmation",
                          }))) return;
                          void runAction("send_delivered");
                        })();
                      }}
                      className="rounded-lg border border-white/15 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                      Send Delivered Confirmation Email
                    </button>
                  </div>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
      {dialog}
    </div>
  );
}
