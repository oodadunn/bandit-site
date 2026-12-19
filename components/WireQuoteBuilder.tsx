"use client";

import { useEffect, useMemo, useState } from "react";
import { AUTO_DELIVERY_CADENCES, AUTO_DELIVERY_COPY, type AutoDeliveryCadence } from "@/lib/auto-delivery";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";
import { WIRE_CATALOG, getWireSku } from "@/lib/wire-catalog";
import { BRAND } from "@/lib/brand";

type Line = { sku: string; quantity: number };

export default function WireQuoteBuilder({ initialSku }: { initialSku?: string }) {
  const start = initialSku && getWireSku(initialSku) ? [{ sku: initialSku, quantity: MIN_BUNDLES_PER_SKU }] : [];
  const [lines, setLines] = useState<Line[]>(start);
  const [skuPick, setSkuPick] = useState(initialSku ?? WIRE_CATALOG[0]?.sku ?? "");
  const [fulfillment, setFulfillment] = useState<"one_time" | "recurring">("one_time");
  const [cadence, setCadence] = useState<AutoDeliveryCadence>("monthly");
  const [customCadence, setCustomCadence] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [form, setForm] = useState({
    customer_name: "",
    company: "",
    email: "",
    phone: "",
    delivery_address: "",
    delivery_city: "",
    delivery_state: "",
    delivery_zip: "",
    equipment_make: "",
    equipment_model: "",
    customer_notes: "",
  });

  const selected = useMemo(
    () => lines.map((line) => ({ ...line, product: getWireSku(line.sku)! })).filter((l) => l.product),
    [lines]
  );

  useEffect(() => {
    function loadQuickOrder() {
      try {
        const raw = sessionStorage.getItem("bandit-wire-quick-order");
        if (!raw) return;
        const parsed = JSON.parse(raw) as { sku: string; quantity: number }[];
        if (Array.isArray(parsed) && parsed.length) setLines(parsed);
      } catch {
        // ignore malformed quick-order payloads
      }
    }
    loadQuickOrder();
    window.addEventListener("bandit-wire-quick-order", loadQuickOrder);
    return () => window.removeEventListener("bandit-wire-quick-order", loadQuickOrder);
  }, []);

  function addSku() {
    if (!getWireSku(skuPick)) return;
    setLines((prev) => {
      const existing = prev.find((l) => l.sku === skuPick);
      if (existing) return prev.map((l) => (l.sku === skuPick ? { ...l, quantity: l.quantity + MIN_BUNDLES_PER_SKU } : l));
      return [...prev, { sku: skuPick, quantity: MIN_BUNDLES_PER_SKU }];
    });
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    try {
      const res = await fetch("/api/wire-quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          fulfillment,
          cadence: fulfillment === "recurring" ? cadence : null,
          custom_cadence: fulfillment === "recurring" && cadence === "custom" ? customCadence : null,
          items: lines.map((l) => ({ productId: l.sku, quantity: l.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quote request failed.");
      localStorage.setItem(
        "bandit-wire-last-order",
        JSON.stringify({ lines, fulfillment, cadence, customCadence, savedAt: new Date().toISOString() })
      );
      setStatus("success");
      setMessage(`Request ${data.order_id ?? ""} received. We will confirm freight and the delivered total.`);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong. Call " + BRAND.phoneDisplay);
    }
  }

  if (status === "success") {
    return (
      <div className="card-dark text-center py-12">
        <h3 className="text-xl font-bold text-white mb-2">Wire request received</h3>
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="card-dark space-y-4">
        <h3 className="text-lg font-bold text-white">1. Choose wire</h3>
        <div className="flex flex-col sm:flex-row gap-3">
          <select value={skuPick} onChange={(e) => setSkuPick(e.target.value)} className="input-field">
            {WIRE_CATALOG.map((p) => (
              <option key={p.sku} value={p.sku}>
                {p.sku} · {p.gaugeLabel} ga · {p.lengthLabel} · {p.tiesPerBundle}/bundle
              </option>
            ))}
          </select>
          <button type="button" onClick={addSku} className="btn-ghost-green shrink-0">
            Add {MIN_BUNDLES_PER_SKU} bundles
          </button>
        </div>
        <div className="space-y-2">
          {selected.map((line) => (
            <div key={line.sku} className="flex items-center justify-between gap-3 border border-[#1F2937] rounded-lg px-3 py-2">
              <div>
                <div className="text-sm text-white font-mono">{line.sku}</div>
                <div className="text-xs text-gray-500">
                  {line.product.weightLb} lb · {line.product.packaging}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={() => setLines((prev) => prev.map((l) => l.sku === line.sku ? { ...l, quantity: Math.max(MIN_BUNDLES_PER_SKU, l.quantity - 1) } : l))}>−</button>
                <span className="text-sm text-white w-8 text-center">{line.quantity}</span>
                <button type="button" className="btn-secondary px-3 py-1 text-xs" onClick={() => setLines((prev) => prev.map((l) => l.sku === line.sku ? { ...l, quantity: l.quantity + 1 } : l))}>+</button>
                <button type="button" className="text-xs text-gray-500 hover:text-white" onClick={() => setLines((prev) => prev.filter((l) => l.sku !== line.sku))}>Remove</button>
              </div>
            </div>
          ))}
          {selected.length === 0 && <p className="text-sm text-gray-500">Add at least one SKU. Minimum {MIN_BUNDLES_PER_SKU} bundles per size.</p>}
        </div>
      </div>

      <div className="card-dark space-y-4">
        <h3 className="text-lg font-bold text-white">2. One-time or recurring delivery</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <button type="button" onClick={() => setFulfillment("one_time")} className={`rounded-xl border p-4 text-left ${fulfillment === "one_time" ? "border-[#39FF14]" : "border-[#1F2937]"}`}>
            <div className="text-white font-semibold">One-time delivery</div>
            <div className="text-xs text-gray-400 mt-1">Ship this request once after we confirm the quote.</div>
          </button>
          <button type="button" onClick={() => setFulfillment("recurring")} className={`rounded-xl border p-4 text-left ${fulfillment === "recurring" ? "border-[#39FF14]" : "border-[#1F2937]"}`}>
            <div className="text-white font-semibold">Recurring delivery</div>
            <div className="text-xs text-gray-400 mt-1">Bi-Weekly, Monthly, Quarterly, or Custom cadence.</div>
          </button>
        </div>
        {fulfillment === "recurring" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {AUTO_DELIVERY_CADENCES.map((c) => (
                <button key={c.id} type="button" onClick={() => setCadence(c.id)} className={`px-3 py-1.5 rounded-full text-xs border ${cadence === c.id ? "border-[#39FF14] text-[#39FF14]" : "border-[#1F2937] text-gray-400"}`}>
                  {c.label}
                </button>
              ))}
            </div>
            {cadence === "custom" && (
              <input className="input-field" placeholder="Describe your cadence, e.g. every 6 weeks" value={customCadence} onChange={(e) => setCustomCadence(e.target.value)} />
            )}
            <p className="text-xs text-gray-400 leading-relaxed">{AUTO_DELIVERY_COPY.reminder}</p>
            <p className="text-xs text-gray-500 leading-relaxed">{AUTO_DELIVERY_COPY.paymentPending}</p>
          </div>
        )}
      </div>

      <div className="card-dark space-y-4">
        <h3 className="text-lg font-bold text-white">3. Delivery details</h3>
        <div className="grid sm:grid-cols-2 gap-4">
          {[
            ["customer_name", "Name *"],
            ["company", "Company *"],
            ["email", "Email *"],
            ["phone", "Phone"],
            ["delivery_address", "Address *"],
            ["delivery_city", "City *"],
            ["delivery_state", "State *"],
            ["delivery_zip", "ZIP *"],
            ["equipment_make", "Baler make"],
            ["equipment_model", "Baler model"],
          ].map(([name, label]) => (
            <div key={name} className={name === "delivery_address" ? "sm:col-span-2" : ""}>
              <label className="input-label">{label}</label>
              <input
                className="input-field"
                required={label.includes("*")}
                value={form[name as keyof typeof form]}
                onChange={(e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))}
              />
            </div>
          ))}
        </div>
        <div>
          <label className="input-label">Notes</label>
          <textarea className="input-field resize-none" rows={3} value={form.customer_notes} onChange={(e) => setForm((prev) => ({ ...prev, customer_notes: e.target.value }))} />
        </div>
        {status === "error" && <p className="text-sm text-red-400">{message}</p>}
        <button type="submit" disabled={status === "loading" || selected.length === 0} className="btn-primary w-full justify-center disabled:opacity-60">
          {status === "loading" ? "Sending..." : "Request delivered quote"}
        </button>
      </div>
    </form>
  );
}
