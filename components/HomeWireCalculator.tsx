"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  HorizontalAutoTieBalerIcon,
  HorizontalManualBalerIcon,
  VerticalBalerIcon,
  WireFormatIcon,
} from "@/components/bandit-icons";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";
import { formatUsdFromCents } from "@/lib/pricing";
import {
  BALES_PER_WEEK_MAX,
  BALES_PER_WEEK_MIN,
  BALES_PER_WEEK_PRESETS,
  CLOSED_DOOR_SIZES,
  DEFAULT_WIRE_BURN_INPUT,
  HORIZONTAL_CLASSES,
  LTL_LIFTGATE_LB,
  MATERIAL_LOADS,
  VERTICAL_CLASSES,
  WEEKS_PER_MONTH,
  calculateWireBurn,
  closedDoorGauge,
  closedDoorLengthsForGauge,
  defaultClosedDoorLengthFt,
  snapClosedDoorLengthFt,
  type BalerFamily,
  type ClosedDoorSize,
  type HorizontalClass,
  type MaterialLoad,
  type VerticalClass,
  type WireBurnInput,
} from "@/lib/wire-burn";

const MATERIAL_GAUGE: Record<MaterialLoad, number> = {
  occ: 14,
  heavy: 13,
  plastic: 12,
};

function formatLb(value: number): string {
  return `${Math.round(value).toLocaleString()} lb`;
}

function formatTies(value: number): string {
  return Math.round(value).toLocaleString();
}

export default function HomeWireCalculator() {
  const [input, setInput] = useState<WireBurnInput>(DEFAULT_WIRE_BURN_INPUT);
  const result = useMemo(() => calculateWireBurn(input), [input]);

  function patch(next: Partial<WireBurnInput>) {
    setInput((current) => {
      const merged = { ...current, ...next };
      const gauge = closedDoorGauge(merged.material);
      return {
        ...merged,
        tieLengthFt: snapClosedDoorLengthFt(gauge, merged.tieLengthFt),
      };
    });
  }

  const showMaterial = input.family === "vertical" || input.horizontalClass === "closed-door";
  const showClosedDoor = input.family === "horizontal" && input.horizontalClass === "closed-door";
  const closedDoorLengths = closedDoorLengthsForGauge(closedDoorGauge(input.material));

  return (
    <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-6 lg:gap-8 items-start min-w-0">
      <div className="card-dark space-y-6 min-w-0">
        <fieldset className="space-y-3 min-w-0">
          <legend className="input-label">1 · Baler type</legend>
          <div className="grid sm:grid-cols-2 gap-3">
            {(
              [
                {
                  id: "vertical" as const,
                  title: "Vertical Baler",
                  line: "Single-loop bale ties",
                  Icon: VerticalBalerIcon,
                },
                {
                  id: "horizontal" as const,
                  title: "Horizontal Baler",
                  line: "Manual-tie, auto-tie, or two-ram",
                  Icon: HorizontalManualBalerIcon,
                },
              ] as const
            ).map((option) => {
              const selected = input.family === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    patch({
                      family: option.id as BalerFamily,
                      material: option.id === "horizontal" ? "heavy" : "occ",
                      tieLengthFt:
                        option.id === "horizontal"
                          ? defaultClosedDoorLengthFt(input.closedDoorSize)
                          : input.tieLengthFt,
                    })
                  }
                  className={`choice-tile min-h-[4.5rem] rounded-xl border px-4 py-3 text-left ${
                    selected
                      ? "border-[var(--green-accent)] bg-[var(--green-bg)]"
                      : "border-[var(--border-default)]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <option.Icon
                      size={28}
                      className={`mt-0.5 shrink-0 ${selected ? "text-[var(--green-accent)]" : "text-[var(--text-secondary)]"}`}
                    />
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">{option.title}</div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">{option.line}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="space-y-3 min-w-0">
          <legend className="input-label">2 · Bale size / machine class</legend>
          <div className="grid sm:grid-cols-2 gap-3">
            {(input.family === "vertical" ? VERTICAL_CLASSES : HORIZONTAL_CLASSES).map((option) => {
              const selected =
                input.family === "vertical"
                  ? input.verticalClass === option.id
                  : input.horizontalClass === option.id;
              const ClassIcon =
                input.family === "vertical"
                  ? VerticalBalerIcon
                  : option.id === "closed-door"
                    ? HorizontalManualBalerIcon
                    : HorizontalAutoTieBalerIcon;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() =>
                    input.family === "vertical"
                      ? patch({ verticalClass: option.id as VerticalClass })
                      : patch({
                          horizontalClass: option.id as HorizontalClass,
                          material: option.id === "closed-door" ? "heavy" : input.material,
                          tieLengthFt:
                            option.id === "closed-door"
                              ? defaultClosedDoorLengthFt(input.closedDoorSize)
                              : input.tieLengthFt,
                        })
                  }
                  className={`choice-tile min-h-[4.75rem] rounded-xl border px-4 py-3 text-left ${
                    selected
                      ? "border-[var(--green-accent)] bg-[var(--green-bg)]"
                      : "border-[var(--border-default)]"
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <ClassIcon
                      size={26}
                      className={`mt-0.5 shrink-0 ${selected ? "text-[var(--green-accent)]" : "text-[var(--text-secondary)]"}`}
                    />
                    <div>
                      <div className="font-semibold text-[var(--text-primary)]">{option.title}</div>
                      <div className="text-xs text-[var(--text-secondary)] mt-1">{option.line}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>

        {showClosedDoor && (
          <fieldset className="space-y-3 min-w-0">
            <legend className="input-label">Closed-door bale size</legend>
            <div className="grid sm:grid-cols-2 gap-3">
              {CLOSED_DOOR_SIZES.map((option) => {
                const selected = input.closedDoorSize === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      patch({
                        closedDoorSize: option.id as ClosedDoorSize,
                        tieLengthFt: defaultClosedDoorLengthFt(option.id as ClosedDoorSize),
                      })
                    }
                    className={`choice-tile min-h-[4.75rem] rounded-xl border px-4 py-3 text-left ${
                      selected
                        ? "border-[var(--green-accent)] bg-[var(--green-bg)]"
                        : "border-[var(--border-default)]"
                    }`}
                  >
                    <div className="font-semibold text-[var(--text-primary)]">{option.title}</div>
                    <div className="text-xs text-[var(--text-secondary)] mt-1">{option.line}</div>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {showMaterial && (
          <fieldset className="space-y-3 min-w-0">
            <legend className="input-label">Material / gauge</legend>
            <div className="flex flex-wrap gap-2">
              {MATERIAL_LOADS.map((option) => {
                const selected = input.material === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => patch({ material: option.id as MaterialLoad })}
                    className={`selector-chip min-h-11 ${
                      selected
                        ? "border-[var(--green-accent)] text-[var(--green-accent)] bg-[var(--green-bg)]"
                        : "border-[var(--border-default)] text-[var(--text-secondary)]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      {option.title}
                      <WireGaugeIndicator gauge={MATERIAL_GAUGE[option.id]} showLabel={false} barWidth={22} />
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        {showClosedDoor && (
          <fieldset className="space-y-3 min-w-0">
            <legend className="input-label">Wire length</legend>
            <p className="text-xs text-[var(--text-tertiary)]">
              Stocked single-loop lengths for {closedDoorGauge(input.material)} ga. Defaults to{" "}
              {defaultClosedDoorLengthFt(input.closedDoorSize)} ft for this bale size.
            </p>
            <div className="flex flex-wrap gap-2">
              {closedDoorLengths.map((lengthFt) => {
                const selected = input.tieLengthFt === lengthFt;
                return (
                  <button
                    key={lengthFt}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => patch({ tieLengthFt: lengthFt })}
                    className={`selector-chip min-h-11 min-w-11 ${
                      selected
                        ? "border-[var(--green-accent)] text-[var(--green-accent)] bg-[var(--green-bg)]"
                        : "border-[var(--border-default)] text-[var(--text-secondary)]"
                    }`}
                  >
                    {lengthFt} ft
                  </button>
                );
              })}
            </div>
          </fieldset>
        )}

        <fieldset className="space-y-3 min-w-0">
          <legend className="input-label">3 · Bales per week</legend>
          <div className="flex items-end justify-between gap-3">
            <div className="font-display text-4xl text-[var(--text-primary)] leading-none">
              {input.balesPerWeek}
            </div>
            <div className="text-xs uppercase tracking-[0.14em] text-[var(--text-tertiary)]">
              bales / week
            </div>
          </div>
          <input
            className="burn-slider"
            type="range"
            min={BALES_PER_WEEK_MIN}
            max={BALES_PER_WEEK_MAX}
            step={1}
            value={input.balesPerWeek}
            aria-valuemin={BALES_PER_WEEK_MIN}
            aria-valuemax={BALES_PER_WEEK_MAX}
            aria-valuenow={input.balesPerWeek}
            aria-label="Bales per week"
            onChange={(event) => patch({ balesPerWeek: Number(event.target.value) })}
          />
          <div className="flex flex-wrap gap-2">
            {BALES_PER_WEEK_PRESETS.map((preset) => {
              const selected = input.balesPerWeek === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => patch({ balesPerWeek: preset })}
                  className={`selector-chip min-h-11 min-w-11 ${
                    selected
                      ? "border-[var(--green-accent)] text-[var(--green-accent)] bg-[var(--green-bg)]"
                      : "border-[var(--border-default)] text-[var(--text-secondary)]"
                  }`}
                >
                  {preset}
                </button>
              );
            })}
          </div>
        </fieldset>
      </div>

      <aside className="card-dark space-y-5 min-w-0 lg:sticky lg:top-24" aria-live="polite">
        <div>
          <p className="badge-green mb-3">Recommended wire</p>
          {result.kind === "single-loop" ? (
            <>
              <h3 className="font-display text-2xl sm:text-3xl text-[var(--text-primary)] flex items-center gap-2">
                <WireFormatIcon format="single-loop" size={28} className="text-[var(--green-accent)]" />
                {result.product.sku}
              </h3>
              <div className="text-sm text-[var(--text-secondary)] mt-2 space-y-1">
                <WireGaugeIndicator gauge={result.product.gauge} />
                <p>
                  {result.product.lengthLabel} · {result.product.tiesPerBundle} ties/bundle · {result.product.finish}{" "}
                  single-loop
                </p>
              </div>
            </>
          ) : (
            <>
              <h3 className="font-display text-2xl sm:text-3xl text-[var(--text-primary)] flex items-center gap-2">
                <WireFormatIcon format={result.kind} size={28} className="text-[var(--green-accent)]" />
                {result.sku}
              </h3>
              <div className="text-sm text-[var(--text-secondary)] mt-2 space-y-1">
                <WireGaugeIndicator gauge={result.gauge} />
                <p>
                  {result.name} · about {result.packageWeightLb.toLocaleString()} lb{" "}
                  {result.kind === "box" ? "box" : "spool"}
                </p>
              </div>
            </>
          )}
          <p className="text-sm text-[var(--text-secondary)] mt-3">{result.strandLabel}</p>
          <p className="text-xs text-[var(--text-tertiary)] mt-2 leading-relaxed">{result.lengthNote}</p>
        </div>

        {result.kind === "single-loop" ? (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-[var(--border-default)] p-3">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Ties / month</dt>
              <dd className="font-semibold text-[var(--text-primary)] mt-1">{formatTies(result.tiesPerMonth)}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-default)] p-3">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Bundles / month</dt>
              <dd className="font-semibold text-[var(--text-primary)] mt-1">{result.bundlesPerMonth}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-default)] p-3">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Published bundle</dt>
              <dd className="font-semibold text-[var(--text-primary)] mt-1">
                {formatUsdFromCents(result.underPalletUnitCents)}
              </dd>
            </div>
            <div className="rounded-lg border border-[var(--border-default)] p-3">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Full pallet</dt>
              <dd className="font-semibold text-[var(--text-primary)] mt-1">
                {result.fullPalletUnitCents != null && result.bundlesPerGaylord != null
                  ? `${formatUsdFromCents(result.fullPalletUnitCents)} · ${result.bundlesPerGaylord} bundles`
                  : "Quote"}
              </dd>
            </div>
          </dl>
        ) : (
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg border border-[var(--border-default)] p-3">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Est. lb / month</dt>
              <dd className="font-semibold text-[var(--text-primary)] mt-1">{formatLb(result.lbPerMonth)}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-default)] p-3">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
                {result.kind === "box" ? "Boxes / month" : "Spools / month"}
              </dt>
              <dd className="font-semibold text-[var(--text-primary)] mt-1">{result.packagesPerMonth}</dd>
            </div>
            <div className="rounded-lg border border-[var(--border-default)] p-3 col-span-2">
              <dt className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Estimate basis</dt>
              <dd className="text-[var(--text-secondary)] mt-1">
                {result.strandsPerBale} wires × typical bale girth, {result.gauge} ga wire weight. Confirm against
                the current spool or box spec. Order box wire by carton or skid, and stem wire by spool count.
              </dd>
            </div>
          </dl>
        )}

        <div className="space-y-2 text-sm">
          <p className="text-[var(--text-secondary)]">
            Monthly math uses {WEEKS_PER_MONTH} weeks. Shipment weight is about {formatLb(result.shipmentWeightLb)}.
          </p>
          <p className="text-[var(--text-secondary)]">{result.cadence}</p>
          {result.liftgate !== "ok" && (
            <p className="rounded-lg border border-[var(--green-border)] bg-[var(--green-bg)] px-3 py-2 text-[var(--text-primary)]">
              Standard LTL liftgates commonly max out around {LTL_LIFTGATE_LB.toLocaleString()} lb.
              {result.liftgate === "over"
                ? " This shipment is at or over that range — order bundles, split the pallet, or confirm dock receiving."
                : " This shipment is approaching that range. Dock-less buyers should confirm liftgate capacity."}
            </p>
          )}
        </div>

        {result.kind === "single-loop" && result.bundlesPerGaylord != null && result.palletCostCents != null && (
          <div className="rounded-lg border border-[var(--border-default)] p-3 text-sm space-y-1">
            <div className="text-xs uppercase tracking-[0.12em] text-[var(--text-tertiary)]">Bundles vs full pallet</div>
            <p className="text-[var(--text-primary)]">
              {result.orderBundles} bundles this month at the published bundle price:{" "}
              {formatUsdFromCents(result.monthlyBundleCostCents)} before freight.
            </p>
            <p className="text-[var(--text-secondary)]">
              A full pallet is {result.bundlesPerGaylord} bundles for {formatUsdFromCents(result.palletCostCents)}{" "}
              before freight
              {result.palletMonths != null
                ? ` — about ${result.palletMonths.toFixed(1)} months of wire at this burn rate.`
                : "."}
            </p>
            {result.recommendPallet && (
              <p className="text-[var(--green-accent)] font-semibold">
                Stepping up to a full pallet lowers the published bundle price if you can receive the pallet weight.
              </p>
            )}
          </div>
        )}

        {result.kind !== "single-loop" && result.alternateQuoteHref && result.alternateName && (
          <p className="text-sm text-[var(--text-secondary)]">
            Also available: {result.alternateName}.{" "}
            <Link href={result.alternateQuoteHref} className="text-[var(--green-accent)] underline">
              Quote {result.alternateSku}
            </Link>
          </p>
        )}

        <p className="text-xs text-[var(--text-tertiary)]">
          {result.kind === "single-loop"
            ? "Published prices are per bundle and per full pallet, before freight. Delivered totals are confirmed on the quote."
            : "Published box and black annealed stem prices are confirmed with freight on the delivered quote before you pay."}
        </p>

        <div className="flex flex-col sm:flex-row flex-wrap gap-3">
          <Link href={result.quoteHref} className="btn-primary w-full sm:w-auto">
            Request Delivered Quote
            <span className="btn-arrow-icon" aria-hidden>
              →
            </span>
          </Link>
          <Link href="/reorder" className="btn-secondary w-full sm:w-auto">
            Quick Reorder
            <span className="btn-arrow-icon" aria-hidden>
              →
            </span>
          </Link>
          <Link href={result.secondaryHref} className="btn-ghost-green w-full sm:w-auto">
            {result.secondaryLabel}
          </Link>
        </div>
        <p className="text-xs text-[var(--text-tertiary)]">
          Need a guided OEM match?{" "}
          <Link href="/wire/find-my-wire" className="text-[var(--green-accent)] underline">
            Find My Wire
          </Link>
          .
        </p>
      </aside>
    </div>
  );
}
