"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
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
import { BOX_WIRE, STUMP_SPOOLS, getWireSku } from "@/lib/wire-catalog";
import { horizontalRetailQuote } from "@/lib/horizontal-retail";
import HorizontalQuantityPresets from "@/components/HorizontalQuantityPresets";
import HorizontalRetailPrice from "@/components/HorizontalRetailPrice";
import {
  clampQuoteQuantity,
  getQuoteProduct,
  quoteFamilyFromParams,
  type QuoteProductKind,
} from "@/lib/quote-products";
import {
  findSkuForSelection,
  resolveInitialSelection,
  type WireSelection,
} from "@/lib/wire-selector";
import { BRAND } from "@/lib/brand";
import { quoteReferenceFromOrderId, writeQuoteConfirmation } from "@/lib/quote-confirmation";
import { readLastOrder, writeLastOrder } from "@/lib/last-order";
import { quoteSubmitHelperText, quoteSubmitIssues } from "@/lib/quote-submit";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue } from "@/lib/form-field-errors";
import { ActiveLinePrice } from "@/components/RetailPrice";
import QuantityPresets from "@/components/QuantityPresets";
import QuantityStepper from "@/components/QuantityStepper";
import TaxExemptionFields, { EMPTY_TAX_EXEMPTION, type TaxExemptionFormValue } from "@/components/TaxExemptionFields";
import UsAddressFields from "@/components/UsAddressFields";
import WireSkuSelector from "@/components/WireSkuSelector";
import SmsOptInCheckbox from "@/components/SmsOptInCheckbox";
import DeliveryAccessorials from "@/components/DeliveryAccessorials";
import {
  EMPTY_DESTINATION_ACCESSORIALS,
  parseDestinationAccessorials,
  type DestinationAccessorials,
} from "@/lib/freight/accessorials";
import { parseQuotePrefillParams } from "@/lib/us-coverage";

type Line = { sku: string; quantity: number };
type ReceivingAccess = "commercial_dock" | "liftgate";

const FAMILIES: Array<{ id: QuoteProductKind; label: string; hint: string }> = [
  { id: "single-loop", label: "Single-loop bale ties", hint: "118 galvanized SKUs, 5-bundle minimum" },
  { id: "stump", label: "Stand / stump / stem wire", hint: "Order by spool: 1–11, 12, or 24-spool truckload" },
  { id: "box", label: "Auto-tie box wire", hint: "50 lb or 100 lb cartons, or a full skid" },
];

const EMPTY_FORM = {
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
};

export default function WireQuoteBuilder({
  initialSku,
  initialQty,
  initialGauge,
  initialLength,
  initialCount,
  initialService,
  initialState,
  initialZip,
  includeHorizontalWire = false,
  restoreLastOrder = false,
}: {
  initialSku?: string;
  initialQty?: number;
  initialGauge?: number | null;
  initialLength?: number | null;
  initialCount?: number | null;
  initialService?: string;
  initialState?: string;
  initialZip?: string;
  includeHorizontalWire?: boolean;
  restoreLastOrder?: boolean;
}) {
  const router = useRouter();
  const directCheckout = isDirectCheckoutEnabled();
  const startProduct = getQuoteProduct(initialSku);
  const startAllowed =
    startProduct && (startProduct.kind === "single-loop" || includeHorizontalWire) ? startProduct : null;
  const startQty = startAllowed
    ? clampQuoteQuantity(startAllowed.kind, initialQty ?? startAllowed.minQty)
    : clampBundleQuantity(initialQty ?? MIN_BUNDLES_PER_SKU);
  const start = startAllowed ? [{ sku: startAllowed.id, quantity: startQty }] : [];
  const [family, setFamily] = useState<QuoteProductKind>(() =>
    includeHorizontalWire
      ? quoteFamilyFromParams({ service: initialService, sku: initialSku })
      : "single-loop"
  );
  const [lines, setLines] = useState<Line[]>(start);
  const [selection, setSelection] = useState<WireSelection>(() =>
    resolveInitialSelection({
      sku: startAllowed?.kind === "single-loop" ? startAllowed.id : initialSku,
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
  const [accessorials, setAccessorials] = useState<DestinationAccessorials>(EMPTY_DESTINATION_ACCESSORIALS);
  const prefill = parseQuotePrefillParams({ state: initialState, zip: initialZip });
  const [form, setForm] = useState({
    ...EMPTY_FORM,
    delivery_state: prefill.state,
    delivery_zip: prefill.zip,
  });
  const [checkoutTaxExemption, setCheckoutTaxExemption] = useState<TaxExemptionFormValue>(EMPTY_TAX_EXEMPTION);
  const [quoteTaxExemption, setQuoteTaxExemption] = useState<TaxExemptionFormValue>(EMPTY_TAX_EXEMPTION);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [checkoutAttempted, setCheckoutAttempted] = useState(false);

  const selected = useMemo(
    () =>
      lines
        .map((line) => {
          const product = getQuoteProduct(line.sku);
          if (!product) return null;
          if (product.kind !== "single-loop" && !includeHorizontalWire) return null;
          const quote = product.wireSku ? retailQuoteForSku(product.wireSku, line.quantity) : null;
          const horizontal = product.wireSku ? null : horizontalRetailQuote(line.sku, line.quantity);
          return { ...line, product, quote, horizontal };
        })
        .filter((l): l is NonNullable<typeof l> => Boolean(l)),
    [lines, includeHorizontalWire]
  );

  const catalogLines = selected.filter((line) => line.quote);
  const pricedHorizontalLines = selected.filter((line) => line.horizontal?.lineTotalCents != null);
  const quoteOnlyLines = selected.filter((line) => !line.quote && line.horizontal?.lineTotalCents == null);
  const subtotalCents =
    catalogLines.reduce((sum, line) => sum + (line.quote?.lineTotalCents ?? 0), 0) +
    pricedHorizontalLines.reduce((sum, line) => sum + (line.horizontal?.lineTotalCents ?? 0), 0);
  const submitIssues = quoteSubmitIssues({
    itemCount: selected.length,
    form,
    requireFullAddress: directCheckout,
  });
  const submitHelper = submitAttempted ? quoteSubmitHelperText(submitIssues) : "";
  const issueMessage = (id: string) =>
    submitAttempted ? submitIssues.find((issue) => issue.id === id)?.message : undefined;
  const addressErrors = {
    street: issueMessage("street"),
    city: issueMessage("city"),
    state: issueMessage("state"),
    zip: issueMessage("zip"),
  };

  function persistLastOrder(nextLines = lines) {
    writeLastOrder({
      lines: nextLines,
      fulfillment,
      cadence,
      customWeeks,
      customCadence,
      customer_name: form.customer_name,
      company: form.company,
      email: form.email,
      phone: form.phone,
      delivery_address: form.delivery_address,
      delivery_city: form.delivery_city,
      delivery_state: form.delivery_state,
      delivery_zip: form.delivery_zip,
      equipment_make: form.equipment_make,
      equipment_model: form.equipment_model,
      customer_notes: form.customer_notes,
      receiving,
      residential_delivery: accessorials.residential_delivery,
      limited_access: accessorials.limited_access,
      delivery_appointment: accessorials.delivery_appointment,
      inside_delivery: accessorials.inside_delivery,
    });
  }

  useEffect(() => {
    function loadQuickOrder() {
      try {
        const raw = sessionStorage.getItem("bandit-wire-quick-order");
        if (!raw) return;
        const parsed = JSON.parse(raw) as { sku: string; quantity: number }[];
        if (Array.isArray(parsed) && parsed.length) {
          setLines(
            parsed
              .map((line) => {
                const product = getQuoteProduct(line.sku);
                if (!product) return null;
                if (product.kind !== "single-loop" && !includeHorizontalWire) return null;
                return { sku: product.id, quantity: clampQuoteQuantity(product.kind, line.quantity) };
              })
              .filter((line): line is Line => Boolean(line))
          );
        }
      } catch {
        // ignore malformed quick-order payloads
      }
    }
    loadQuickOrder();
    window.addEventListener("bandit-wire-quick-order", loadQuickOrder);
    return () => window.removeEventListener("bandit-wire-quick-order", loadQuickOrder);
  }, [includeHorizontalWire]);

  useEffect(() => {
    if (!restoreLastOrder) return;
    const saved = readLastOrder();
    if (!saved) return;
    if (saved.lines?.length) {
      setLines(
        saved.lines
          .map((line) => {
            const product = getQuoteProduct(line.sku);
            if (!product) return null;
            return { sku: product.id, quantity: clampQuoteQuantity(product.kind, line.quantity) };
          })
          .filter((line): line is Line => Boolean(line))
      );
    }
    setForm((prev) => ({
      ...prev,
      customer_name: saved.customer_name || prev.customer_name,
      company: saved.company || prev.company,
      email: saved.email || prev.email,
      phone: saved.phone || prev.phone,
      delivery_address: saved.delivery_address || prev.delivery_address,
      delivery_city: saved.delivery_city || prev.delivery_city,
      delivery_state: saved.delivery_state || prev.delivery_state,
      delivery_zip: saved.delivery_zip || prev.delivery_zip,
      equipment_make: saved.equipment_make || prev.equipment_make,
      equipment_model: saved.equipment_model || prev.equipment_model,
      customer_notes: saved.customer_notes || prev.customer_notes,
    }));
    if (saved.receiving === "liftgate" || saved.receiving === "commercial_dock") {
      setReceiving(saved.receiving);
    }
    setAccessorials(parseDestinationAccessorials(saved));
    if (saved.fulfillment === "recurring" || saved.fulfillment === "one_time") {
      setFulfillment(saved.fulfillment);
    }
    if (saved.cadence === "biweekly" || saved.cadence === "monthly" || saved.cadence === "quarterly" || saved.cadence === "custom") {
      setCadence(saved.cadence);
    }
    if (typeof saved.customWeeks === "number") setCustomWeeks(saved.customWeeks);
    if (saved.customCadence) setCustomCadence(saved.customCadence);
  }, [restoreLastOrder, includeHorizontalWire]);

  useEffect(() => {
    if (!initialSku && initialGauge == null && initialLength == null && initialCount == null) return;
    const product = getQuoteProduct(initialSku);
    if (product?.kind === "single-loop" || (!product && (initialGauge != null || initialLength != null || initialCount != null))) {
      setSelection(
        resolveInitialSelection({
          sku: product?.kind === "single-loop" ? product.id : initialSku,
          gauge: initialGauge,
          lengthFt: initialLength,
          tiesPerBundle: initialCount,
        })
      );
    }
  }, [initialSku, initialGauge, initialLength, initialCount]);

  function addLine(sku: string, quantity?: number) {
    const product = getQuoteProduct(sku);
    if (!product) return;
    if (product.kind !== "single-loop" && !includeHorizontalWire) return;
    const nextQty = clampQuoteQuantity(product.kind, quantity ?? product.minQty);
    setLines((prev) => {
      const existing = prev.find((l) => l.sku === product.id);
      if (!existing) return [...prev, { sku: product.id, quantity: nextQty }];
      if (quantity != null && quantity > product.minQty) {
        return prev.map((l) => (l.sku === product.id ? { ...l, quantity: Math.max(l.quantity, nextQty) } : l));
      }
      return prev.map((l) =>
        l.sku === product.id ? { ...l, quantity: clampQuoteQuantity(product.kind, l.quantity + product.minQty) } : l
      );
    });
  }

  function addSku(quantity = MIN_BUNDLES_PER_SKU) {
    if (!getWireSku(skuPick)) return;
    addLine(skuPick, quantity);
  }

  function setLineQuantity(sku: string, quantity: number, kind: QuoteProductKind) {
    setLines((prev) =>
      prev.map((l) => (l.sku === sku ? { ...l, quantity: clampQuoteQuantity(kind, quantity) } : l))
    );
  }

  async function startCheckout() {
    setCheckoutAttempted(true);
    if (selected.length === 0) {
      setStatus("idle");
      setMessage("Add at least one wire SKU to your cart to checkout.");
      const targetId = window.matchMedia("(min-width: 1024px)").matches ? "quote-cart-desktop" : "quote-cart";
      scrollToFieldIssue({ id: "cart", message: "Add at least one wire SKU to your cart to checkout.", targetId });
      return;
    }
    setStatus("checkout");
    setMessage("");
    try {
      const res = await fetch("/api/stripe/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: fulfillment === "recurring" ? "subscription" : "payment",
          items: lines
            .filter((l) => getQuoteProduct(l.sku)?.kind === "single-loop")
            .map((l) => ({ sku: l.sku, quantity: l.quantity })),
          cadence: fulfillment === "recurring" ? cadence : null,
          customWeeks: fulfillment === "recurring" && cadence === "custom" ? customWeeks : null,
          email: form.email || undefined,
          taxExempt: checkoutTaxExemption.taxExempt,
          taxExemptionId: checkoutTaxExemption.taxExempt ? checkoutTaxExemption.taxExemptionId : "",
          taxExemptionState: checkoutTaxExemption.taxExempt ? checkoutTaxExemption.taxExemptionState : "",
          companyName: form.company || undefined,
          sms_opt_in: smsOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Checkout is unavailable. Request a quote instead.");
      persistLastOrder();
      window.location.href = data.url;
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Checkout failed. Call " + BRAND.phoneDisplay);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const issues = quoteSubmitIssues({
      itemCount: selected.length,
      form,
      requireFullAddress: directCheckout,
    });
    if (issues.length) {
      setSubmitAttempted(true);
      setStatus("idle");
      setMessage("");
      const targetId =
        issues[0].targetId === "quote-cart"
          ? window.matchMedia("(min-width: 1024px)").matches
            ? "quote-cart-desktop"
            : "quote-cart"
          : issues[0].targetId;
      scrollToFieldIssue({ ...issues[0], targetId });
      return;
    }
    setSubmitAttempted(false);
    setStatus("loading");
    try {
      const res = await fetch("/api/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          receiving_access: receiving,
          residential_delivery: accessorials.residential_delivery,
          limited_access: accessorials.limited_access,
          delivery_appointment: accessorials.delivery_appointment,
          inside_delivery: accessorials.inside_delivery,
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
          sms_opt_in: smsOptIn,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Quote request failed.");
      persistLastOrder();
      const orderId = typeof data.order_id === "string" ? data.order_id : null;
      const reference = quoteReferenceFromOrderId(orderId);
      writeQuoteConfirmation({
        orderId,
        reference,
        email: form.email,
        company: form.company,
        customerName: form.customer_name,
        items: selected.map((line) => ({
          sku: line.sku,
          name: line.product.name,
          quantity: line.quantity,
          unitLabel:
            line.product.kind === "single-loop"
              ? line.quantity === 1
                ? "bundle"
                : "bundles"
                : line.product.kind === "stump"
                ? line.quantity === 1
                  ? "spool"
                  : "spools"
                : line.quantity === 1
                  ? "carton"
                  : "cartons",
          lineTotalCents: line.quote?.lineTotalCents ?? line.horizontal?.lineTotalCents ?? null,
        })),
        subtotalCents: catalogLines.length > 0 || pricedHorizontalLines.length > 0 ? subtotalCents : null,
        deliveryAddress: form.delivery_address,
        deliveryCity: form.delivery_city,
        deliveryState: form.delivery_state,
        deliveryZip: form.delivery_zip,
        receiving,
        taxExempt: quoteTaxExemption.taxExempt,
        taxExemptionId: quoteTaxExemption.taxExempt ? quoteTaxExemption.taxExemptionId : "",
        taxExemptionState: quoteTaxExemption.taxExempt ? quoteTaxExemption.taxExemptionState : "",
        fulfillment,
        cadenceLabel:
          fulfillment === "recurring"
            ? cadence === "custom"
              ? customCadence || `every ${customWeeks} weeks`
              : cadence.replace("_", "-")
            : null,
      });
      setStatus("success");
      router.push(`/quote/thank-you?ref=${encodeURIComponent(reference)}`);
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Something went wrong. Call " + BRAND.phoneDisplay);
    }
  }

  const renderCartRail = (id: string) => (
    <div
      id={id}
      tabIndex={-1}
      className={`card-dark space-y-4 ${selected.length === 0 ? "border border-[#39FF14]" : ""} ${
        submitAttempted && selected.length === 0 ? "border-red-400" : ""
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-bold text-[var(--text-primary)]">Your order</h3>
        <span className="text-xs text-[var(--text-tertiary)]">
          {selected.length} {selected.length === 1 ? "item" : "items"}
        </span>
      </div>
      <div className="space-y-3">
        {selected.map((line) => (
          <div key={line.sku} className="space-y-3 border border-[var(--border-default)] rounded-lg px-3 py-3 min-w-0">
            <div className="min-w-0">
              <div className="text-sm text-[var(--text-primary)] font-mono">{line.sku}</div>
              <div className="text-xs text-[var(--text-tertiary)]">
                {line.product.kind === "single-loop" && line.product.wireSku
                  ? `${line.product.wireSku.weightLb} lb · ${line.product.wireSku.packaging}${
                      line.product.wireSku.bundlesPerGaylord
                        ? ` · full pallet is ${line.product.wireSku.bundlesPerGaylord} bundles`
                        : ""
                    }`
                  : `${line.product.name} · ${line.product.packageLabel}`}
              </div>
            </div>
            {line.quote ? (
              <ActiveLinePrice
                quote={line.quote}
                tiesPerBundle={line.product.wireSku?.tiesPerBundle}
                showUnitPrices
              />
            ) : (
              <HorizontalRetailPrice sku={line.sku} quantity={line.quantity} compact />
            )}
            <div className="flex flex-nowrap items-center justify-between gap-2">
              <QuantityStepper
                quantity={line.quantity}
                onDecrement={() => setLineQuantity(line.sku, line.quantity - 1, line.product.kind)}
                onIncrement={() => setLineQuantity(line.sku, line.quantity + 1, line.product.kind)}
              />
              <button
                type="button"
                className="min-h-[44px] px-2 text-sm text-[var(--text-tertiary)] hover:text-[var(--text-primary)] shrink-0"
                onClick={() => setLines((prev) => prev.filter((l) => l.sku !== line.sku))}
              >
                Remove
              </button>
            </div>
            {line.product.wireSku ? (
              <QuantityPresets
                product={line.product.wireSku}
                quantity={line.quantity}
                compact
                onSelect={(quantity) => setLineQuantity(line.sku, quantity, line.product.kind)}
              />
            ) : (
              <HorizontalQuantityPresets
                sku={line.sku}
                quantity={line.quantity}
                compact
                onSelect={(quantity) => setLineQuantity(line.sku, quantity, line.product.kind)}
              />
            )}
          </div>
        ))}
        {selected.length === 0 && (
          <p className="text-sm font-semibold text-[#39FF14]">
            Your quote cart is empty — click Add {MIN_BUNDLES_PER_SKU} bundles or Add 1 pallet
          </p>
        )}
        {(catalogLines.length > 0 || pricedHorizontalLines.length > 0) && (
          <div className="flex items-center justify-between pt-2">
            <span className="text-sm text-gray-400">Wire subtotal before freight</span>
            <span className="text-white font-bold">{formatUsdFromCents(subtotalCents)}</span>
          </div>
        )}
        {pricedHorizontalLines.some((line) => line.horizontal?.delivered) && (
          <p className="text-xs text-gray-500">
            24-spool truckload stem pricing is delivered in standard regions. West Coast and Florida totals are confirmed on the quote.
          </p>
        )}
        {quoteOnlyLines.length > 0 && (
          <p className="text-xs text-gray-500">
            Galvanized high-tensile spools are quote on request. We confirm the delivered total before payment.
          </p>
        )}
      </div>
    </div>
  );

  const quoteFields = (
    <>
      <div className="grid sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setReceiving("commercial_dock")}
          className={`rounded-xl border p-4 text-left ${receiving === "commercial_dock" ? "border-[#39FF14]" : "border-[#1F2937]"}`}
        >
          <div className="text-white font-semibold">Loading dock</div>
          <div className="text-xs text-gray-400 mt-1">Dock-high door or forklift that can unload a pallet from the truck.</div>
        </button>
        <button
          type="button"
          onClick={() => setReceiving("liftgate")}
          className={`rounded-xl border p-4 text-left ${receiving === "liftgate" ? "border-[#39FF14]" : "border-[#1F2937]"}`}
        >
          <div className="text-white font-semibold">Liftgate delivery</div>
          <div className="text-xs text-gray-400 mt-1">No loading dock or forklift. The carrier lowers the pallet to ground level with a truck liftgate.</div>
        </button>
      </div>
      <DeliveryAccessorials idPrefix="quote-accessorial" value={accessorials} onChange={setAccessorials} />
      <div className="grid sm:grid-cols-2 gap-4">
        {[
          ["customer_name", "Name *", "quote-customer-name"],
          ["company", "Company *", "quote-company"],
          ["email", "Email *", "quote-email"],
          ["phone", "Phone", "quote-phone"],
        ].map(([name, label, id]) => (
          <div key={name}>
            <label className="input-label" htmlFor={id}>{label}</label>
            <input
              id={id}
              className={fieldControlClass("input-field", Boolean(issueMessage(name === "customer_name" ? "name" : name)))}
              type={name === "email" ? "email" : "text"}
              value={form[name as keyof typeof form]}
              aria-invalid={Boolean(issueMessage(name === "customer_name" ? "name" : name))}
              onChange={(e) => setForm((prev) => ({ ...prev, [name]: e.target.value }))}
            />
            <FieldError message={issueMessage(name === "customer_name" ? "name" : name)} />
          </div>
        ))}
      </div>
      <UsAddressFields
        idPrefix="quote"
        streetName="delivery_address"
        streetRequired={directCheckout}
        cityRequired={directCheckout}
        stateRequired={directCheckout}
        zipRequired
        zipLabel="Shipping ZIP"
        errors={addressErrors}
        value={{
          street: form.delivery_address,
          city: form.delivery_city,
          state: form.delivery_state,
          zip: form.delivery_zip,
        }}
        onChange={(next) =>
          setForm((prev) => ({
            ...prev,
            delivery_address: next.street,
            delivery_city: next.city,
            delivery_state: next.state,
            delivery_zip: next.zip,
          }))
        }
      />
      <div className="grid sm:grid-cols-2 gap-4">
        {[
          ["equipment_make", "Baler make"],
          ["equipment_model", "Baler model"],
        ].map(([name, label]) => (
          <div key={name}>
            <label className="input-label">{label}</label>
            <input
              className="input-field"
              type="text"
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
      <SmsOptInCheckbox id="quote-sms-opt-in" checked={smsOptIn} onChange={setSmsOptIn} />
    </>
  );

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(300px,360px)] lg:gap-6 lg:items-start space-y-6 lg:space-y-0"
    >
      <div className="space-y-6 min-w-0">
        {!directCheckout && (
          <div className="card-dark border-l-2 border-[#39FF14] space-y-2">
            <p className="text-sm font-semibold text-white">Freight-included quotes, confirmed before you pay</p>
            <p className="text-sm text-gray-400 leading-relaxed">{LTL_FREIGHT_QUOTE_COPY}</p>
          </div>
        )}

        <div className="card-dark space-y-4">
          <h3 className="text-lg font-bold text-[var(--text-primary)]">1. Choose wire</h3>
          {includeHorizontalWire && (
            <div className="grid gap-2 sm:grid-cols-3">
              {FAMILIES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setFamily(option.id)}
                  className={`choice-tile rounded-xl border p-3 text-left ${family === option.id ? "border-[#39FF14]" : "border-[#1F2937]"}`}
                >
                  <div className="text-sm font-semibold text-white">{option.label}</div>
                  <div className="text-xs text-gray-400 mt-1">{option.hint}</div>
                </button>
              ))}
            </div>
          )}
          {(!includeHorizontalWire || family === "single-loop") && (
            <WireSkuSelector selection={selection} onSelectionChange={setSelection} onAddBundles={addSku} />
          )}
          {includeHorizontalWire && family === "stump" && (
            <div className="grid gap-2 sm:grid-cols-2">
              {STUMP_SPOOLS.map((spool) => (
                <button
                  key={spool.id}
                  type="button"
                  onClick={() => addLine(spool.id, 1)}
                  className="choice-tile rounded-xl border border-[#1F2937] p-4 text-left hover:border-[#39FF14]"
                >
                  <div className="text-xs uppercase tracking-[0.14em] text-[#39FF14]">{spool.id}</div>
                  <div className="text-sm font-semibold text-white mt-1">{spool.name}</div>
                  <div className="text-xs text-gray-400 mt-1">
                    {spool.finish} · {spool.gauge} ga · about {spool.weightLb.toLocaleString()} lb spool
                  </div>
                  <div className="mt-2">
                    <HorizontalRetailPrice sku={spool.id} compact />
                  </div>
                </button>
              ))}
            </div>
          )}
          {includeHorizontalWire && family === "box" && (
            <div className="grid gap-2 sm:grid-cols-2">
              {BOX_WIRE.map((box) => (
                <button
                  key={box.id}
                  type="button"
                  onClick={() => addLine(box.id, 1)}
                  className="choice-tile rounded-xl border border-[#1F2937] p-4 text-left hover:border-[#39FF14]"
                >
                  <div className="text-xs uppercase tracking-[0.14em] text-[#39FF14]">{box.id}</div>
                  <div className="text-sm font-semibold text-white mt-1">{box.name}</div>
                  <div className="text-xs text-gray-400 mt-1">
                    {box.finish} · {box.gauge} ga · {box.weightLb} lb carton · {box.cartonsPerSkid} / skid
                  </div>
                  <div className="mt-2">
                    <HorizontalRetailPrice sku={box.id} compact />
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="lg:hidden">{renderCartRail("quote-cart")}</div>

        <div className="card-dark space-y-4">
          <h3 className="text-lg font-bold text-white">2. One-time or recurring delivery</h3>
          <div className="grid sm:grid-cols-2 gap-3">
            <button type="button" onClick={() => setFulfillment("one_time")} className={`choice-tile rounded-xl border p-4 text-left ${fulfillment === "one_time" ? "border-[#39FF14]" : "border-[#1F2937]"}`}>
              <div className="text-white font-semibold">One-time order</div>
              <div className="text-xs text-gray-400 mt-1">
                {directCheckout
                  ? "Pay now with card or ACH Direct Debit. Stripe collects shipping, phone, and optional company name."
                  : "Tell us the bundle, spool, or box quantity. We confirm the delivered total, including LTL freight, before payment."}
              </div>
            </button>
            <button type="button" onClick={() => setFulfillment("recurring")} className={`choice-tile rounded-xl border p-4 text-left ${fulfillment === "recurring" ? "border-[#39FF14]" : "border-[#1F2937]"}`}>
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
          {directCheckout && quoteOnlyLines.length === 0 && (
            <>
              <TaxExemptionFields idPrefix="checkout-tax" value={checkoutTaxExemption} onChange={setCheckoutTaxExemption} />
              <SmsOptInCheckbox id="checkout-sms-opt-in" checked={smsOptIn} onChange={setSmsOptIn} />
              {checkoutAttempted && selected.length === 0 ? (
                <p className="form-error-summary" role="alert">
                  Add at least one wire SKU to your cart to checkout.
                </p>
              ) : null}
              {status === "error" && <p className="text-sm text-red-400">{message}</p>}
              <button
                type="button"
                onClick={startCheckout}
                disabled={status === "checkout"}
                className="btn-primary w-full justify-center disabled:opacity-60"
              >
                {status === "checkout" ? "Starting checkout..." : fulfillment === "recurring" ? "Start auto-delivery checkout" : "Checkout with card or ACH"}
              </button>
            </>
          )}
        </div>

        <div className="card-dark space-y-4 overflow-visible">
          <h3 className="text-lg font-bold text-white">
            {directCheckout ? "3. Request a quote instead" : "3. Where it ships"}
          </h3>
          <p className="text-sm text-gray-400">
            {directCheckout
              ? "Use this path for custom freight, stump wire, box wire, multi-pallet quotes, or if you want Bandit Wire to confirm the delivered total before you pay."
              : "Share the street address, whether you have a loading dock or need liftgate delivery, and your email and company. We quote exact delivered freight so the total is clear before you pay."}
          </p>
          {quoteFields}
          {submitAttempted && submitIssues.length ? <FormErrorSummary issues={submitIssues} /> : null}
          {submitHelper && !submitIssues.length ? (
            <p className="text-sm text-[#39FF14]" role="status">
              {submitHelper}
            </p>
          ) : null}
          {status === "error" && message && (
            <p className="text-sm text-red-400">{message}</p>
          )}
          <button
            type="submit"
            disabled={status === "loading" || status === "success"}
            className={`${directCheckout ? "btn-secondary" : "btn-primary"} w-full justify-center disabled:opacity-60`}
          >
            {status === "loading" || status === "success" ? "Sending..." : directCheckout ? "Request Quote" : QUOTE_CTA_LABEL}
          </button>
        </div>
      </div>

      <aside className="hidden lg:block lg:sticky lg:top-24">{renderCartRail("quote-cart-desktop")}</aside>
    </form>
  );
}
