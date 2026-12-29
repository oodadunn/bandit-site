"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import { BANDIT_PHOTOS } from "@/lib/images";
import {
  FINDER_BRANDS,
  OEM_60X30,
  OEM_72X30,
  OEM_HORIZONTAL,
  oemOrderHref,
  type OemVerticalRow,
} from "@/lib/oem-compatibility";
import { getWireSku } from "@/lib/wire-catalog";
import { RetailPriceStack } from "@/components/RetailPrice";
import {
  HorizontalAutoTieBalerIcon,
  HorizontalManualBalerIcon,
  VerticalBalerIcon,
  WireFormatIcon,
} from "@/components/bandit-icons";
import WireGaugeIndicator from "@/components/WireGaugeIndicator";
import { parsePrimaryGauge } from "@/lib/wire-gauge";
import {
  closedDoorLengthsForGauge,
  closedDoorSku,
  snapClosedDoorLengthFt,
} from "@/lib/wire-burn";

type BalerKind = "60x30" | "72x30" | "horizontal";
type HorizontalKind = "closed-end" | "auto-tie";
type ClosedDoorSize = "60x30" | "72x30";

const CLOSED_DOOR_FINDER_GAUGE = 13;

const STEP1 = [
  {
    id: "60x30" as const,
    title: "Vertical 60×30",
    line: "Standard mill-size · 14 ft single-loop ties",
    photo: BANDIT_PHOTOS.baler60x30,
  },
  {
    id: "72x30" as const,
    title: "Vertical 72×30 / 72×40",
    line: "Heavy-duty · 14 ft ties, 5–6 strands per bale",
    photo: BANDIT_PHOTOS.baler72x30,
  },
  {
    id: "horizontal" as const,
    title: "Horizontal auto-tie / closed-end",
    line: "Stump wire or single-loop ties",
    photo: BANDIT_PHOTOS.horizontalAutotie,
  },
];

function FinderKindIcon({ kind }: { kind: BalerKind }) {
  if (kind === "horizontal") {
    return <HorizontalAutoTieBalerIcon size={22} className="shrink-0 text-[var(--text-secondary)]" />;
  }
  return <VerticalBalerIcon size={22} className="shrink-0 text-[var(--text-secondary)]" />;
}

function modelsFor(kind: BalerKind, brand: string) {
  if (kind === "60x30") return OEM_60X30.filter((row) => row.manufacturer === brand);
  if (kind === "72x30") return OEM_72X30.filter((row) => row.manufacturer === brand);
  return OEM_HORIZONTAL.filter((row) => row.manufacturer === brand);
}

function selectedVerticalRow(kind: BalerKind | null, brand: string, model: string): OemVerticalRow | undefined {
  if (!kind || kind === "horizontal" || !brand || !model) return undefined;
  return (modelsFor(kind, brand) as OemVerticalRow[]).find((row) => row.models === model);
}

export default function FindMyWireSelector() {
  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<BalerKind | null>(null);
  const [brand, setBrand] = useState<string>("");
  const [model, setModel] = useState<string>("");
  const [horizontalKind, setHorizontalKind] = useState<HorizontalKind>("auto-tie");
  const [closedDoorSize, setClosedDoorSize] = useState<ClosedDoorSize>("60x30");
  const [closedDoorLengthFt, setClosedDoorLengthFt] = useState(14);
  const [extraDeep, setExtraDeep] = useState(false);
  const closedDoorLengths = closedDoorLengthsForGauge(CLOSED_DOOR_FINDER_GAUGE);

  const recommendation = useMemo(() => {
    if (!kind) return null;
    const selected = selectedVerticalRow(kind, brand, model);
    if (selected?.orderSkus?.[0] && selected.finderGauge && selected.finderLength && selected.finderTies) {
      const sku = selected.orderSkus[0];
      const product = getWireSku(sku);
      return {
        gauge: selected.finderGauge,
        length: selected.finderLength,
        ties: selected.finderTies,
        sku,
        href: `${oemOrderHref(sku)}${product ? `&length=${product.lengthFt}&gauge=${product.gauge}` : ""}`,
        quoteHref: null as string | null,
      };
    }
    if (kind === "60x30") {
      return {
        gauge: "14 ga for standard OCC; 13 ga for heavy OCC or plastics",
        length: "14 ft single-loop",
        ties: "Use every tie slot; typically 4–6 ties per bale, one direction only",
        sku: "BW-SL-14GV-14F-125",
        href: "/wire/order?sku=BW-SL-14GV-14F-125&length=14&gauge=14",
        quoteHref: null as string | null,
      };
    }
    if (kind === "72x30") {
      if (extraDeep || model.includes("MP7242")) {
        return {
          gauge: "13 ga, or 12 ga for extra-dense loads",
          length: "15–16 ft single-loop",
          ties: "5–6 ties per bale, one direction only",
          sku: "BW-SL-13GV-16F-125",
          href: "/wire/order?sku=BW-SL-13GV-16F-125&length=16&gauge=13",
          quoteHref: null as string | null,
        };
      }
      return {
        gauge: "13 ga recommended for wide bales",
        length: "14 ft single-loop",
        ties: "5–6 ties per bale, one direction only",
        sku: "BW-SL-13GV-14F-125",
        href: "/wire/order?sku=BW-SL-13GV-14F-125&length=14&gauge=13",
        quoteHref: null as string | null,
      };
    }
    if (horizontalKind === "closed-end") {
      const lengthFt = snapClosedDoorLengthFt(CLOSED_DOOR_FINDER_GAUGE, closedDoorLengthFt);
      const sku = closedDoorSku(CLOSED_DOOR_FINDER_GAUGE, lengthFt);
      return {
        gauge: "12 ga or 13 ga",
        length: `${lengthFt} ft single-loop (verify bale height)`,
        ties: "4–5 ties per bale, one direction only",
        sku,
        href: `/wire/order?sku=${sku}&length=${lengthFt}&gauge=${CLOSED_DOOR_FINDER_GAUGE}`,
        quoteHref: null as string | null,
      };
    }
    return {
      gauge: "11 ga or 12 ga",
      length: "50 lb or 100 lb box wire carton, or ~1,800 lb stump/carrier spool",
      ties: "Continuous auto-tie",
      sku: null as string | null,
      href: "/wire/stump",
      quoteHref: "/quote?service=stump",
    };
  }, [kind, extraDeep, model, horizontalKind, brand, closedDoorLengthFt]);

  const product = recommendation?.sku ? getWireSku(recommendation.sku) : undefined;
  const brandModels = kind && brand ? modelsFor(kind, brand) : [];

  return (
    <div className="space-y-8 min-w-0">
      <ol className="flex flex-wrap gap-3 text-xs uppercase tracking-[0.16em] text-[var(--text-tertiary)]">
        {["Baler type", "Brand or size", "Recommended wire"].map((label, index) => (
          <li
            key={label}
            className={`selector-chip px-3 py-1 ${
              step === index + 1
                ? "border-[var(--green-accent)] text-[var(--text-primary)]"
                : "border-[var(--border-default)]"
            }`}
          >
            Step {index + 1}: {label}
          </li>
        ))}
      </ol>

      {step === 1 && (
        <div className="step-panel grid sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          {STEP1.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setKind(card.id);
                setBrand("");
                setModel("");
                setExtraDeep(false);
                setClosedDoorSize("60x30");
                setClosedDoorLengthFt(14);
                setStep(2);
              }}
              className="media-card group flex h-full min-w-0 flex-col overflow-hidden text-left"
            >
              <CoverImage
                src={card.photo.src}
                alt={card.photo.alt}
                sizes="(min-width: 1024px) 22vw, 90vw"
                className="media-frame rounded-xl"
                zoom
              />
              <div className="pt-3">
                <div className="font-display text-xl text-[var(--text-primary)] flex items-start gap-2">
                  <FinderKindIcon kind={card.id} />
                  <span className="min-w-0">
                    {card.title}
                    <span className="card-arrow" aria-hidden>
                      →
                    </span>
                  </span>
                </div>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{card.line}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {step === 2 && kind && (
        <div className="step-panel space-y-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Pick an OEM brand and model, or continue with bale size only.
          </p>
          <div className="flex flex-wrap gap-2">
            {FINDER_BRANDS.filter((name) => modelsFor(kind, name).length > 0).map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setBrand(name);
                  setModel("");
                }}
                className={`selector-chip ${
                  brand === name
                    ? "border-[var(--green-accent)] text-[var(--green-accent)]"
                    : "border-[var(--border-default)] text-[var(--text-secondary)]"
                }`}
              >
                {name}
              </button>
            ))}
          </div>
          {brandModels.length > 0 && (
            <div className="grid sm:grid-cols-2 gap-3">
              {brandModels.map((row) => (
                <button
                  key={row.models}
                  type="button"
                  onClick={() => {
                    setModel(row.models);
                    if ("balerType" in row) {
                      setHorizontalKind(row.balerType.toLowerCase().includes("manual") ? "closed-end" : "auto-tie");
                    }
                    if (row.models.includes("MP7242")) setExtraDeep(true);
                    else setExtraDeep(false);
                  }}
                  className={`choice-tile min-w-0 rounded-xl border p-4 text-left ${
                    model === row.models ? "border-[var(--green-accent)]" : "border-[var(--border-default)]"
                  }`}
                >
                  <div className="font-semibold text-[var(--text-primary)]">{row.models}</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">
                    {"baleSize" in row ? row.baleSize : row.crossSection}
                  </div>
                  {"baleWeight" in row && (
                    <div className="text-xs text-[var(--text-secondary)] mt-1">{row.baleWeight}</div>
                  )}
                </button>
              ))}
            </div>
          )}
          {kind === "72x30" && (
            <label className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
              <input
                type="checkbox"
                checked={extraDeep}
                onChange={(e) => setExtraDeep(e.target.checked)}
              />
              Extra-deep 72×42 chamber (typically 15–16 ft ties)
            </label>
          )}
          {kind === "horizontal" && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setHorizontalKind("auto-tie")}
                  className={`selector-chip ${horizontalKind === "auto-tie" ? "border-[var(--green-accent)] text-[var(--green-accent)]" : "border-[var(--border-default)]"}`}
                >
                  <span className="inline-flex items-center gap-2">
                    <HorizontalAutoTieBalerIcon size={18} />
                    Auto-tie / two-ram
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setHorizontalKind("closed-end");
                    setClosedDoorLengthFt(closedDoorSize === "72x30" ? 16 : 14);
                  }}
                  className={`selector-chip ${horizontalKind === "closed-end" ? "border-[var(--green-accent)] text-[var(--green-accent)]" : "border-[var(--border-default)]"}`}
                >
                  <span className="inline-flex items-center gap-2">
                    <HorizontalManualBalerIcon size={18} />
                    Closed-end manual tie
                  </span>
                </button>
              </div>
              {horizontalKind === "closed-end" && (
                <>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setClosedDoorSize("60x30");
                        setClosedDoorLengthFt(14);
                      }}
                      className={`selector-chip ${closedDoorSize === "60x30" ? "border-[var(--green-accent)] text-[var(--green-accent)]" : "border-[var(--border-default)]"}`}
                    >
                      Standard 60×30 · 14 ft
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setClosedDoorSize("72x30");
                        setClosedDoorLengthFt(16);
                      }}
                      className={`selector-chip ${closedDoorSize === "72x30" ? "border-[var(--green-accent)] text-[var(--green-accent)]" : "border-[var(--border-default)]"}`}
                    >
                      Heavy-duty 72×30 / 72×40 · 16 ft
                    </button>
                  </div>
                  <div>
                    <p className="input-label mb-2">Wire length</p>
                    <div className="flex flex-wrap gap-2">
                      {closedDoorLengths.map((lengthFt) => (
                        <button
                          key={lengthFt}
                          type="button"
                          aria-pressed={closedDoorLengthFt === lengthFt}
                          onClick={() => setClosedDoorLengthFt(lengthFt)}
                          className={`selector-chip min-h-11 ${
                            closedDoorLengthFt === lengthFt
                              ? "border-[var(--green-accent)] text-[var(--green-accent)] bg-[var(--green-bg)]"
                              : "border-[var(--border-default)] text-[var(--text-secondary)]"
                          }`}
                        >
                          {lengthFt} ft
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-secondary" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="button" className="btn-primary" onClick={() => setStep(3)}>
              See recommended wire
            </button>
          </div>
        </div>
      )}

      {step === 3 && recommendation && (
        <div className="step-panel grid lg:grid-cols-2 gap-8 items-start min-w-0">
          <CoverImage
            src={
              kind === "horizontal" && horizontalKind === "auto-tie"
                ? BANDIT_PHOTOS.standStumpSpool.src
                : recommendation.sku
                  ? BANDIT_PHOTOS.singleLoopBundle.src
                  : BANDIT_PHOTOS.palletShipping.src
            }
            alt={
              kind === "horizontal" && horizontalKind === "auto-tie"
                ? BANDIT_PHOTOS.standStumpSpool.alt
                : recommendation.sku
                  ? BANDIT_PHOTOS.singleLoopBundle.alt
                  : BANDIT_PHOTOS.palletShipping.alt
            }
            aspect={
              kind === "horizontal" && horizontalKind === "auto-tie"
                ? BANDIT_PHOTOS.standStumpSpool.aspect
                : recommendation.sku
                  ? BANDIT_PHOTOS.singleLoopBundle.aspect
                  : BANDIT_PHOTOS.palletShipping.aspect
            }
            sizes="(min-width: 1024px) 40vw, 90vw"
            className="media-frame rounded-xl"
          />
          <div className="space-y-4 min-w-0">
            <div className="badge-green">Recommended match</div>
            <h2 className="font-display text-3xl text-[var(--text-primary)] flex items-center gap-2">
              <WireFormatIcon
                format={kind === "horizontal" && horizontalKind === "auto-tie" ? "stump" : "single-loop"}
                size={28}
                className="text-[var(--green-accent)]"
              />
              {kind === "horizontal" && horizontalKind === "auto-tie" ? "Stump / auto-tie wire" : "Single-loop bale ties"}
            </h2>
            <dl className="grid sm:grid-cols-2 gap-4">
              {[
                ["Gauge", recommendation.gauge],
                ["Length / format", recommendation.length],
                ["Ties per bale", recommendation.ties],
                ["Baler", [brand, model].filter(Boolean).join(" ") || "Size only"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs uppercase tracking-[0.14em] text-[var(--text-tertiary)]">{label}</dt>
                  <dd className="text-[var(--text-primary)] mt-1">
                    {label === "Gauge" && parsePrimaryGauge(value) != null ? (
                      <span className="inline-flex flex-wrap items-center gap-2">
                        <WireGaugeIndicator gauge={parsePrimaryGauge(value)!} />
                        <span>{value}</span>
                      </span>
                    ) : (
                      value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {product && <RetailPriceStack product={product} showUnitPrices />}
            <div className="flex flex-wrap gap-3">
              <Link href={recommendation.href} className="btn-primary">
                {recommendation.sku ? "Order matching bundles" : "View stump wire"}
                <span className="btn-arrow-icon" aria-hidden>
                  →
                </span>
              </Link>
              {recommendation.quoteHref && (
                <Link href={recommendation.quoteHref} className="btn-secondary">
                  Request a quote
                </Link>
              )}
              <button type="button" className="btn-secondary" onClick={() => setStep(2)}>
                Back
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
