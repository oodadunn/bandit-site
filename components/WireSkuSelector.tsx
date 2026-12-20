"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { RetailPriceStack } from "@/components/RetailPrice";
import { MIN_BUNDLES_PER_SKU } from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";
import {
  BALER_WIRE_PRESETS,
  STANDARD_TIE_LENGTH_FT,
  applyBundleChange,
  applyGaugeChange,
  applyLengthChange,
  availableGauges,
  bundleCountsFor,
  findSkuForSelection,
  formatGaugeLabel,
  formatLengthLabel,
  formatSelectionSummary,
  lengthsForGauge,
  searchWireSkus,
  selectionFromSku,
  type WireSelection,
} from "@/lib/wire-selector";

type Props = {
  selection: WireSelection;
  onSelectionChange: (selection: WireSelection) => void;
  onAddBundles: (quantity: number) => void;
};

function pillClass(active: boolean, subtle = false): string {
  if (active) {
    return "border-[var(--green-accent)] bg-[var(--green-accent)] text-[var(--green-dark)]";
  }
  if (subtle) {
    return "border-[var(--green-border)] bg-[var(--green-bg)] text-[var(--text-primary)]";
  }
  return "border-[var(--border-default)] bg-[var(--bg-primary)] text-[var(--text-secondary)] hover:border-[var(--green-accent)] hover:text-[var(--text-primary)]";
}

export default function WireSkuSelector({ selection, onSelectionChange, onAddBundles }: Props) {
  const searchId = useId();
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchActive, setSearchActive] = useState(false);

  const gauges = useMemo(() => availableGauges(), []);
  const lengths = useMemo(() => lengthsForGauge(selection.gauge), [selection.gauge]);
  const bundleCounts = useMemo(
    () => bundleCountsFor(selection.gauge, selection.lengthFt),
    [selection.gauge, selection.lengthFt]
  );
  const product = findSkuForSelection(selection);
  const searchResults = useMemo(() => searchWireSkus(searchQuery, 5), [searchQuery]);
  const matchingPresetId = BALER_WIRE_PRESETS.find(
    (preset) => preset.gauge === selection.gauge && preset.lengthFt === selection.lengthFt
  )?.id;

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!searchWrapRef.current?.contains(event.target as Node)) {
        setSearchActive(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function chooseSku(sku: string) {
    const next = selectionFromSku(sku);
    if (!next) return;
    onSelectionChange(next);
    setSearchQuery(sku);
    setSearchActive(false);
  }

  return (
    <div className="space-y-5 min-w-0">
      <div>
        <div className="text-xs uppercase tracking-[0.14em] text-[var(--text-tertiary)] mb-2">Quick baler presets</div>
        <div className="flex flex-wrap gap-2">
          {BALER_WIRE_PRESETS.map((preset) => {
            const active = matchingPresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onSelectionChange({
                    gauge: preset.gauge,
                    lengthFt: preset.lengthFt,
                    tiesPerBundle: preset.tiesPerBundle,
                  })
                }
                className={`min-w-0 rounded-full border px-3 py-2 text-left transition-colors ${pillClass(active)}`}
              >
                <span className="block text-sm font-semibold leading-tight">{preset.label}</span>
                <span className={`block text-[11px] mt-0.5 ${active ? "opacity-80" : "text-[var(--text-tertiary)]"}`}>
                  {preset.detail} · {preset.sku}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <fieldset className="min-w-0">
        <legend className="input-label">Gauge</legend>
        <p className="text-xs text-[var(--text-tertiary)] mb-2">Lower gauge = thicker, stronger wire</p>
        <div className="flex flex-wrap gap-2">
          {gauges.map((gauge) => {
            const active = selection.gauge === gauge;
            return (
              <button
                key={gauge}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectionChange(applyGaugeChange(selection, gauge))}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${pillClass(active)}`}
              >
                {formatGaugeLabel(gauge)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="input-label">Tie length</legend>
        <p className="text-xs text-[var(--text-tertiary)] mb-2">
          Lengths shown for {formatGaugeLabel(selection.gauge)}. 14 ft is the standard 60×30 / 72×30 length.
        </p>
        <div className="flex flex-wrap gap-2">
          {lengths.map((lengthFt) => {
            const active = selection.lengthFt === lengthFt;
            const standard = lengthFt === STANDARD_TIE_LENGTH_FT;
            return (
              <button
                key={lengthFt}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectionChange(applyLengthChange(selection, lengthFt))}
                className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${pillClass(active, standard)}`}
              >
                {formatLengthLabel(lengthFt)}
              </button>
            );
          })}
        </div>
      </fieldset>

      <fieldset className="min-w-0">
        <legend className="input-label">Ties per bundle</legend>
        {bundleCounts.length === 1 ? (
          <div className="inline-flex items-center rounded-full border border-[var(--green-border)] bg-[var(--green-bg)] px-3 py-1.5 text-sm font-semibold text-[var(--text-primary)]">
            {bundleCounts[0]}/bundle
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {bundleCounts.map((count) => {
              const active = selection.tiesPerBundle === count;
              return (
                <button
                  key={count}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectionChange(applyBundleChange(selection, count))}
                  className={`px-3 py-1.5 rounded-full text-sm font-semibold border transition-colors ${pillClass(active)}`}
                >
                  {count}/bundle
                </button>
              );
            })}
          </div>
        )}
      </fieldset>

      <div ref={searchWrapRef} className="relative min-w-0">
        <button
          type="button"
          className="text-sm text-[var(--green-accent)] font-semibold"
          aria-expanded={searchOpen}
          aria-controls={searchId}
          onClick={() => {
            setSearchOpen((open) => !open);
            setSearchActive(true);
          }}
        >
          {searchOpen ? "Hide SKU search" : "Know your SKU?"}
        </button>
        {searchOpen && (
          <div className="mt-2">
            <label className="sr-only" htmlFor={searchId}>
              Search SKU
            </label>
            <input
              id={searchId}
              className="input-field"
              value={searchQuery}
              placeholder="Search SKU, e.g. 1413GV125"
              autoComplete="off"
              onFocus={() => setSearchActive(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchActive(true);
              }}
            />
            {searchActive && searchQuery.trim() && (
              <ul
                className="mt-1 w-full max-h-[13.5rem] overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-primary)] shadow-sm"
                role="listbox"
              >
                {searchResults.length === 0 ? (
                  <li className="px-3 py-2 text-sm text-[var(--text-tertiary)]">No matching SKUs</li>
                ) : (
                  searchResults.map((row) => (
                    <li key={row.sku}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={product?.sku === row.sku}
                        className="w-full px-3 py-2 text-left text-sm hover:bg-[var(--green-bg)]"
                        onClick={() => chooseSku(row.sku)}
                      >
                        <span className="font-mono text-[var(--text-primary)]">{row.sku}</span>
                        <span className="block text-xs text-[var(--text-tertiary)]">
                          {row.gaugeLabel} ga · {row.lengthLabel} · {row.tiesPerBundle}/bundle
                        </span>
                      </button>
                    </li>
                  ))
                )}
              </ul>
            )}
          </div>
        )}
      </div>

      {product && (
        <SelectedWireSummary product={product} onAddBundles={onAddBundles} />
      )}
    </div>
  );
}

function SelectedWireSummary({
  product,
  onAddBundles,
}: {
  product: WireSku;
  onAddBundles: (quantity: number) => void;
}) {
  return (
    <div className="rounded-xl border border-[var(--green-border)] bg-[var(--green-bg)] p-4 space-y-3 min-w-0">
      <div>
        <div className="text-xs uppercase tracking-[0.14em] text-[var(--text-tertiary)]">Selected wire</div>
        <div className="font-mono text-sm sm:text-base text-[var(--text-primary)] mt-1 break-words">
          {formatSelectionSummary(product)}
        </div>
        <div className="text-xs text-[var(--text-secondary)] mt-1">
          {product.weightLb} lb bundle
          {product.bundlesPerGaylord ? ` · full pallet is ${product.bundlesPerGaylord} bundles` : ""}
        </div>
      </div>
      <RetailPriceStack product={product} />
      <div className="flex flex-col sm:flex-row flex-wrap gap-2">
        <button type="button" onClick={() => onAddBundles(MIN_BUNDLES_PER_SKU)} className="btn-primary w-full sm:w-auto">
          Add {MIN_BUNDLES_PER_SKU} bundles
        </button>
        {product.bundlesPerGaylord != null && (
          <button
            type="button"
            onClick={() => onAddBundles(product.bundlesPerGaylord ?? MIN_BUNDLES_PER_SKU)}
            className="btn-ghost-green w-full sm:w-auto"
          >
            Add 1 pallet
          </button>
        )}
      </div>
    </div>
  );
}
