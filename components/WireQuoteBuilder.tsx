"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AUTO_DELIVERY_CADENCES, AUTO_DELIVERY_COPY, type AutoDeliveryCadence } from "@/lib/auto-delivery";
import {
  isDirectCheckoutEnabled,
  LTL_FREIGHT_QUOTE_COPY,
  QUOTE_CTA_LABEL,
} from "@/lib/direct-checkout";
import {
  clampBundleQuantity,
  formatUsdFromCents,
  FREIGHT_CHECKOUT_NOTE,
  MIN_BUNDLES_PER_SKU,
  retailQuoteForSku,
} from "@/lib/pricing";
import { getWireSku } from "@/lib/wire-catalog";
import {
  findSkuForSelection,
  resolveInitialSelection,
  type WireSelection,
} from "@/lib/wire-selector";
import { BRAND } from "@/lib/brand";
import { ActiveLinePrice } from "@/components/RetailPrice";
import QuantityPresets from "@/components/QuantityPresets";
import TaxExemptionFields, { EMPTY_TAX_EXEMPTION, type TaxExemptionFormValue } from "@/components/TaxExemptionFields";
import WireSkuSelector from "@/components/WireSkuSelector";

type Line = { sku: string; quantity: number };
type ReceivingAccess = "commercial_dock" | "liftgate";

export default function WireQuoteBuilder({
  initialSku,
  initialQty,
  initialGauge,
  initialLength,
  initialCount,
}: {
  initialSku?: string;
  initialQty?: number;
  initialGauge?: number | null;
  initialLength?: number | null;
  initialCount?: number | null;
}) {
  const directCheckout = isDirectCheckoutEnabled();
  const startQty = clampBundleQuantity(initialQty ?? MIN_BUNDLES_PER_SKU);
  const start = initialSku && getWireSku(initialSku) ? [{ sku: initialSku, quantity: startQty }] : [];
  const [lines, setLines] = useState<Line[]>(start);
  const [selection, setSelection] = useState<WireSelection>(() =>
    resolveInitialSelection({
      sku: initialSku,
      gauge: initialGauge,
      lengthFt: initialLength,
      tiesPerBundle: initialCount,
    })
  );
  const skuPick = findSkuForSelection(selection)?.sku ?? "";
  const [fulfillment, setFulfillment] = useState<"one_time" | "recurring">("one_time");
  const [cadence, setCadence] = useState<AutoDeliveryCadence>("monthly");
  const [customWeeks, setCustomWeeks] = useState(6);
  const [customCadence, setCustomCadence] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "checkout" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const [receiving, setReceiving] = useState<ReceivingAccess>("commercial_dock");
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
  const [checkoutTaxExemption, setCheckoutTaxExemption] = useState<TaxExemptionFormValue>(EMPTY_TAX_EXEMPTION);
  const [quoteTaxExemption, setQuoteTaxExemption] = useState<TaxExemptionFormValue>(EMPTY_TAX_EXEMPTION);
  const successRef = useRef<HTMLDivElement>(null);

  const selected = useMemo(
    () =>
      lines
        .map((line) => {
          const product = getWireSku(line.sku);
          if (!product) return null;
          return { ...line, product, quote: retailQuoteForSku(product, line.quantity) };
        })
        .filter((l): l is NonNullable<typeof l> => Boolean(l)),
    [lines]
  );

  const subtotalCents = selected.reduce((sum, line) => sum + line.quote.lineTotalCents, 0);

  useEffect(() => {
    function loadQuickOrder() {
      try {
        const raw = sessionStorage.getItem("bandit-wire-quick-order");
        if (!raw) return;
        const parsed = JSON.parse(raw) as { sku: string; quantity: number }[];
        if (Array.isArray(parsed) && parsed.length) {
          setLines(parsed.map((line) => ({ sku: line.sku, quantity: clampBundleQuantity(line.quantity) })));
        }
      } catch {
        // ignore malformed quick-order payloads
      }
    }
    loadQuickOrder();
    window.addEventListener("bandit-wire-quick-order", loadQuickOrder);
    return () => window.removeEventListener("bandit-wire-quick-order", loadQuickOrder);
  }, []);

  useEffect(() => {
    if (!initialSku && initialGauge == null && initialLength == null && initialCount == null) return;
    setSelection(
      resolveInitialSelection({
        sku: initialSku,
        gauge: initialGauge,
        lengthFt: initialLength,
        tiesPerBundle: initialCount,
      })
    );
  }, [initialSku, initialGauge, initialLength, initialCount]);

  useEffect(() => {
    if (status !== "success") return;
    successRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [status]);

  function addSku(quantity = MIN_BUNDLES_PER_SKU) {
    if (!getWireSku(skuPick)) return;
    const nextQty = clampBundleQuantity(quantity);
    setLines((prev) => {
      const existing = prev.find((l) => l.sku === skuPick);
      if (!existing) return [...prev, { sku: skuPick, quantity: nextQty }];
      if (quantity > MIN_BUNDLES_PER_SKU) {
        return prev.map((l) => (l.sku === skuPick ? { ...l, quantity: Math.max(l.quantity, nextQty) } : l));
      }
      return prev.map((l) => (l.sku === skuPick ? { ...l, quantity: clampBundleQuantity(l.quantity + MIN_BUNDLES_PER_SKU) } : l));
    });
  }

  async function startCheckout() {
    setStatus("checkout");
    setMessage("");
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: fulfillment === "recurring" ? "subscription" : "payment",
          items: lines.map((l) => ({ sku: l.sku, quantity: l.quantity })),
          cadence: fulfillment === "recurring" ? cadence : null,
          customWeeks: fulfillment === "recurring" && cadence === "custom" ? customWeeks : null,
          email: form.email || undefined,
          taxExempt: checkoutTaxExemption.taxExempt,
          taxExemptionId: checkoutTaxExemption.taxExempt ? checkoutTaxExemption.taxExemptionId : "",
          taxExemptionState: checkoutTaxExemption.taxExempt ? checkoutTaxExemption.taxExemptionState : "",
          companyName: form.company || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Checkout is unavailable. Request a quote instead.");
      localStorage.setItem(
        "bandit-wire-last-order",
        JSON.stringify({
          lines,
          fulfillment,
          cadence,
          customWeeks,
          customCadence,
          savedAt: new Date().toISOString(),
        })
      );
      window.location.href = data.url;
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Checkout failed. Call " + BRAND.phoneDisplay);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("loading");
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          receiving_access: receiving,
          fulfillment,
          cadence: fulfillment === "recurring" ? cadence : null,
          custom_cadence:
            fulfillment === "recurring" && cadence === "custom"
              ? customCadence || `every ${customWeeks} weeks`
              : null,
          items: lines.map((l) => ({ productId: l.sku, quantity: l.quantity })),
          tax_exempt: quoteTaxExemption.taxExempt,
          tax_exemption_id: quoteTaxExemption.taxExempt ? quoteTaxExemption.taxExemptionId : "",
          tax_exemption_state: quoteTaxExemption.taxExempt ? quoteTaxExemption.taxExemptionState : "",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quote request failed.");
      localStorage.setItem(
        "bandit-wire-last-order",
        JSON.stringify({ lines, fulfillment, cadence, customWeeks, customCadence, savedAt: new Date().toISOString() })
      );
      setStatus("success");
      setMessage(
        data.order_id
          ? `Request ${data.order_id} received. We will confirm freight and the delivered total, and a confirmation email is on the way.`
          : "Request received. We will confirm freight and the delivered total, and a confirmation email is on the way."
      );
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong. Call " + BRAND.phoneDisplay);
    }
  }

  if (status === "success") {
    return (
      <div ref={successRef} className="card-dark text-center py-12">
        <h3 className="text-xl font-bold text-white mb-2">Delivered quote request received</h3>
        <p className="text-gray-400 text-sm">{message}</p>
      </div>
    );
  }

  const quoteFields = (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setReceiving("commercial_dock")}
          className={`rounded-xl border p-4 text-left ${receiving === "commercial_dock" ? "border-[#39FF14]" : "border-[#1F2937]"}`}
        >
          <div className="text-white font-semibold">Commercial dock</div>
          <div className="text-xs text-gray-400 mt-1">Dock-high door or forklift that can unload a pallet from the truck.</div>
        </button>
        <button
          type="button"
          onClick={() => setReceiving("liftgate")}
          className={`rounded-xl border p-4 text-left ${receiving === "liftgate" ? "border-[#39FF14]" : "border-[#1F2937]"}`}
        >
          <div className="text-white font-semibold">Liftgate needed</div>
          <div className="text-xs text-gray-400 mt-1">No dock-high unload. We include liftgate in the delivered freight quote.</div>
        </button>
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        {[
          ["customer_name", "Name *"],
          ["company", "Company *"],
          ["email", "Email *"],
          ["phone", "Phone"],
          ["delivery_zip", "Shipping ZIP *"],
          ["delivery_city", directCheckout ? "City *" : "City"],
          ["delivery_state", directCheckout ? "State *" : "State"],
          ["delivery_address", directCheckout ? "Address *" : "Address"],
          ["equipment_make", "Baler make"],
          ["equipment_model", "Baler model"],
        ].map(([name, label]) => (
          <div key={name} className={name === "delivery_address" ? "sm:col-span-2" : ""}>
            <label className="input-label">{label}</label>
            <input
              className="input-field"
              type={name === "email" ? "email" : "text"}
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
      <TaxExemptionFields idPrefix="quote-tax" value={quoteTaxExemption} onChange={setQuoteTaxExemption} />
    </>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-6">
      {!directCheckout && (
        <div className="card-dark border-l-2 border-[#39FF14] space-y-2">
          <p className="text-sm font-semibold text-white">Freight-included quotes, confirmed before you pay</p>
          <p className="text-sm text-gray-400 leading-relaxed">{LTL_FREIGHT_QUOTE_COPY}</p>
        </div>
      )}

      <div className="card-dark space-y-4">
        <h3 className="text-lg font-bold text-[var(--text-primary)]">1. Choose wire</h3>
        <WireSkuSelector selection={selection} onSelectionChange={setSelection} onAddBundles={addSku} />
        <div className="space-y-2">
          {selected.map((line) => (
            <div key={line.sku} className="space-y-3 border border-[var(--border-default)] rounded-lg px-3 py-3 min-w-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="text-sm text-[var(--text-primary)] font-mono">{line.sku}</div>
                  <div className="text-xs text-[var(--text-tertiary)]">
                    {line.product.weightLb} lb · {line.product.packaging}
                    {line.product.bundlesPerGaylord
                      ? ` · full pallet is ${line.product.bundlesPerGaylord} bundles`
                      : ""}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <ActiveLinePrice quote={line.quote} />
                  <button type="button" className="btn-secondary min-h-[44px] min-w-[44px] px-3 py-2 text-base" onClick={() => setLines((prev) => prev.map((l) => l.sku === line.sku ? { ...l, quantity: clampBundleQuantity(l.quantity - 1) } : l))}>−</button>
                  <span className="text-sm text-[var(--text-primary)] w-8 text-center">{line.quantity}</span>
                  <button type="button" className="btn-secondary min-h-[44px] min-w-[44px] px-3 py-2 text-base" onClick={() => setLines((prev) => prev.map((l) => l.sku === line.sku ? { ...l, quantity: clampBundleQuantity(l.quantity + 1) } : l))}>+</button>
                  <button type="button" className="min-h-[44px] px-2 text-sm text-[var(--text-tertiary)] hover:text-[var(--text-primary)]" onClick={() => setLines((prev) => prev.filter((l) => l.sku !== line.sku))}>Remove</button>
                </div>
              </div>
              <QuantityPresets
                product={line.product}
                quantity={line.quantity}
                onSelect={(quantity) => setLines((prev) => prev.map((l) => l.sku === line.sku ? { ...l, quantity: clampBundleQuantity(quantity) } : l))}
              />
            </div>
          ))}
          {selected.length === 0 && <p className="text-sm text-gray-500">Add at least one SKU. Minimum {MIN_BUNDLES_PER_SKU} bundles per size.</p>}
          {selected.length > 0 && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-sm text-gray-400">Wire subtotal before freight</span>
              <span className="text-white font-bold">{formatUsdFromCents(subtotalCents)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="card-dark space-y-4">
        <h3 className="text-lg font-bold text-white">2. One-time or recurring delivery</h3>
        <div className="grid sm:grid-cols-2 gap-3">
          <button type="button" onClick={() => setFulfillment("one_time")} className={`rounded-xl border p-4 text-left ${fulfillment === "one_time" ? "border-[#39FF14]" : "border-[#1F2937]"}`}>
            <div className="text-white font-semibold">One-time order</div>
            <div className="text-xs text-gray-400 mt-1">
              {directCheckout
                ? "Pay now with card or ACH Direct Debit. Stripe collects shipping, phone, and optional company name."
                : "Tell us the bundle or pallet quantity. We confirm the delivered total, including LTL freight, before payment."}
            </div>
          </button>
          <button type="button" onClick={() => setFulfillment("recurring")} className={`rounded-xl border p-4 text-left ${fulfillment === "recurring" ? "border-[#39FF14]" : "border-[#1F2937]"}`}>
            <div className="text-white font-semibold">Recurring auto-delivery</div>
            <div className="text-xs text-gray-400 mt-1">
              {directCheckout
                ? "Save card or ACH and ship on a Bi-Weekly, Monthly, Quarterly, or Custom cadence."
                : "Request Bi-Weekly, Monthly, Quarterly, or Custom cadence. We email you 1 week before every shipment so you can postpone."}
            </div>
          </button>
        </div>
        {fulfillment === "recurring" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
              {AUTO_DELIVERY_CADENCES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCadence(c.id)}
                  className={`inline-flex min-h-[44px] items-center justify-center rounded-lg border px-3.5 py-2.5 text-sm ${
                    cadence === c.id
                      ? "border-[var(--green-accent)] bg-[var(--green-accent)] text-[var(--green-dark)]"
                      : "border-[var(--border-default)] bg-[var(--bg-primary)] text-[var(--text-primary)]"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {cadence === "custom" && (
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="input-label">Custom cadence (weeks)</label>
                  <input
                    className="input-field"
                    type="number"
                    min={1}
                    max={12}
                    value={customWeeks}
                    onChange={(e) => setCustomWeeks(Math.min(12, Math.max(1, Math.floor(Number(e.target.value) || 1))))}
                  />
                </div>
                <div>
                  <label className="input-label">Quote note (optional)</label>
                  <input className="input-field" placeholder="e.g. every 6 weeks" value={customCadence} onChange={(e) => setCustomCadence(e.target.value)} />
                </div>
              </div>
            )}
            <p className="text-xs text-gray-400 leading-relaxed">
              {directCheckout ? AUTO_DELIVERY_COPY.checkoutReminder : AUTO_DELIVERY_COPY.reminder}
            </p>
            <p className="text-xs text-gray-500 leading-relaxed">
              {directCheckout ? AUTO_DELIVERY_COPY.checkoutPaymentReady : AUTO_DELIVERY_COPY.paymentReady}
            </p>
          </div>
        )}
        <p className="text-xs text-gray-400 leading-relaxed">{directCheckout ? FREIGHT_CHECKOUT_NOTE : LTL_FREIGHT_QUOTE_COPY}</p>
        {directCheckout && (
          <>
            <TaxExemptionFields idPrefix="checkout-tax" value={checkoutTaxExemption} onChange={setCheckoutTaxExemption} />
            {status === "error" && <p className="text-sm text-red-400">{message}</p>}
            <button
              type="button"
              onClick={startCheckout}
              disabled={status === "checkout" || selected.length === 0}
              className="btn-primary w-full justify-center disabled:opacity-60"
            >
              {status === "checkout" ? "Starting checkout..." : fulfillment === "recurring" ? "Start auto-delivery checkout" : "Checkout with card or ACH"}
            </button>
          </>
        )}
      </div>

      <div className="card-dark space-y-4">
        <h3 className="text-lg font-bold text-white">
          {directCheckout ? "3. Request a quote instead" : "3. Where it ships"}
        </h3>
        <p className="text-sm text-gray-400">
          {directCheckout
            ? "Use this path for custom freight, stump wire, multi-pallet quotes, or if you want Bandit Wire to confirm the delivered total before you pay."
            : "Share the shipping ZIP, whether you have a commercial dock or need a liftgate, and your email and company. We quote exact delivered freight so the total is clear before you pay."}
        </p>
        {quoteFields}
        {status === "error" && !directCheckout && <p className="text-sm text-red-400">{message}</p>}
        <button type="submit" disabled={status === "loading" || selected.length === 0} className={`${directCheckout ? "btn-secondary" : "btn-primary"} w-full justify-center disabled:opacity-60`}>
          {status === "loading" ? "Sending..." : directCheckout ? "Request Quote" : QUOTE_CTA_LABEL}
        </button>
      </div>
    </form>
  );
}
