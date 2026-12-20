"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import CoverImage from "@/components/CoverImage";
import { BANDIT_PHOTOS } from "@/lib/images";
import { FINDER_BRANDS, OEM_60X30, OEM_72X30, OEM_HORIZONTAL } from "@/lib/oem-compatibility";
import { getWireSku } from "@/lib/wire-catalog";
import { RetailPriceStack } from "@/components/RetailPrice";

type BalerKind = "60x30" | "72x30" | "horizontal";
type HorizontalKind = "closed-end" | "auto-tie";

const STEP1 = [
  {
    id: "60x30" as const,
    title: "Vertical 60×30",
    line: "Typical: 14 ft single-loop ties",
    photo: BANDIT_PHOTOS.baler60x30,
  },
  {
    id: "72x30" as const,
    title: "Vertical 72×30",
    line: "Typical: 14 ft ties, 5–6 per bale",
    photo: BANDIT_PHOTOS.baler72x30,
  },
  {
    id: "horizontal" as const,
    title: "Horizontal auto-tie / closed-end",
    line: "Stump wire or 14 ft ties",
    photo: BANDIT_PHOTOS.horizontalAutotie,
  },
];

function modelsFor(kind: BalerKind, brand: string) {
  if (kind === "60x30") return OEM_60X30.filter((row) => row.manufacturer === brand);
  if (kind === "72x30") return OEM_72X30.filter((row) => row.manufacturer === brand);
  return OEM_HORIZONTAL.filter((row) => row.manufacturer === brand);
}

export default function FindMyWireSelector() {
  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<BalerKind | null>(null);
  const [brand, setBrand] = useState<string>("");
  const [model, setModel] = useState<string>("");
  const [horizontalKind, setHorizontalKind] = useState<HorizontalKind>("auto-tie");
  const [extraDeep, setExtraDeep] = useState(false);

  const recommendation = useMemo(() => {
    if (!kind) return null;
    if (kind === "60x30") {
      return {
        gauge: "13 ga for heavy OCC or plastics; 14 ga for standard OCC",
        length: "14 ft single-loop",
        ties: "4–5 ties per bale, one direction only",
        sku: "1413GV125",
        href: "/wire/order?sku=1413GV125&length=14&gauge=13",
        quoteHref: null as string | null,
      };
    }
    if (kind === "72x30") {
      if (extraDeep || model.includes("MP7242")) {
        return {
          gauge: "13 ga, or 12 ga for extra-dense loads",
          length: "16 ft single-loop",
          ties: "5–6 ties per bale, one direction only",
          sku: "1613GV125",
          href: "/wire/order?sku=1613GV125&length=16&gauge=13",
          quoteHref: null as string | null,
        };
      }
      return {
        gauge: "13 ga recommended for wide bales",
        length: "14 ft single-loop",
        ties: "5–6 ties per bale, one direction only",
        sku: "1413GV125",
        href: "/wire/order?sku=1413GV125&length=14&gauge=13",
        quoteHref: null as string | null,
      };
    }
    if (horizontalKind === "closed-end") {
      return {
        gauge: "12 ga or 13 ga",
        length: "14 ft single-loop (verify bale height)",
        ties: "4–5 ties per bale, one direction only",
        sku: "1413GV125",
        href: "/wire/order?sku=1413GV125&length=14",
        quoteHref: null as string | null,
      };
    }
    return {
      gauge: "11 ga or 12 ga",
      length: "100 lb box wire or 1,000–1,800 lb stump/carrier spool",
      ties: "Continuous auto-tie",
      sku: null as string | null,
      href: "/wire/stump",
      quoteHref: "/quote?service=stump",
    };
  }, [kind, extraDeep, model, horizontalKind]);

  const product = recommendation?.sku ? getWireSku(recommendation.sku) : undefined;
  const brandModels = kind && brand ? modelsFor(kind, brand) : [];

  return (
    <div className="space-y-8 min-w-0">
      <ol className="flex flex-wrap gap-3 text-xs uppercase tracking-[0.16em] text-[var(--text-tertiary)]">
        {["Baler type", "Brand or size", "Recommended wire"].map((label, index) => (
          <li
            key={label}
            className={`px-3 py-1 rounded-full border ${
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
        <div className="grid sm:grid-cols-3 gap-5">
          {STEP1.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={() => {
                setKind(card.id);
                setBrand("");
                setModel("");
                setExtraDeep(false);
                setStep(2);
              }}
              className="min-w-0 overflow-hidden text-left group"
            >
              <CoverImage
                src={card.photo.src}
                alt={card.photo.alt}
                sizes="(min-width: 640px) 30vw, 90vw"
                className="rounded-xl"
              />
              <div className="pt-3">
                <div className="font-display text-xl text-[var(--text-primary)]">{card.title}</div>
                <p className="text-sm text-[var(--text-secondary)] mt-1">{card.line}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {step === 2 && kind && (
        <div className="space-y-6">
          <p className="text-sm text-[var(--text-secondary)]">
            Pick an OEM brand and model, or continue with bale size only.
          </p>
          <div className="flex flex-wrap gap-2">
            {FINDER_BRANDS.filter((name) => modelsFor(kind, name).length > 0 || kind !== "72x30" || name !== "PTR").map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => {
                  setBrand(name);
                  setModel("");
                }}
                className={`px-3 py-1.5 rounded-full text-sm border ${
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
                  }}
                  className={`min-w-0 rounded-xl border p-4 text-left ${
                    model === row.models ? "border-[var(--green-accent)]" : "border-[var(--border-default)]"
                  }`}
                >
                  <div className="font-semibold text-[var(--text-primary)]">{row.models}</div>
                  <div className="text-xs text-[var(--text-secondary)] mt-1">
                    {"baleSize" in row ? row.baleSize : row.crossSection}
                  </div>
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
              Extra-deep 72×42 chamber (typically 16 ft ties)
            </label>
          )}
          {kind === "horizontal" && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setHorizontalKind("auto-tie")}
                className={`px-3 py-1.5 rounded-full text-sm border ${horizontalKind === "auto-tie" ? "border-[var(--green-accent)] text-[var(--green-accent)]" : "border-[var(--border-default)]"}`}
              >
                Auto-tie / two-ram
              </button>
              <button
                type="button"
                onClick={() => setHorizontalKind("closed-end")}
                className={`px-3 py-1.5 rounded-full text-sm border ${horizontalKind === "closed-end" ? "border-[var(--green-accent)] text-[var(--green-accent)]" : "border-[var(--border-default)]"}`}
              >
                Closed-end manual tie
              </button>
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
        <div className="grid lg:grid-cols-2 gap-8 items-start min-w-0">
          <CoverImage
            src={recommendation.sku ? BANDIT_PHOTOS.singleLoopBundle.src : BANDIT_PHOTOS.palletShipping.src}
            alt={recommendation.sku ? BANDIT_PHOTOS.singleLoopBundle.alt : BANDIT_PHOTOS.palletShipping.alt}
            sizes="(min-width: 1024px) 40vw, 90vw"
            className="rounded-xl"
          />
          <div className="space-y-4 min-w-0">
            <div className="badge-green">Recommended match</div>
            <h2 className="font-display text-3xl text-[var(--text-primary)]">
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
                  <dd className="text-[var(--text-primary)] mt-1">{value}</dd>
                </div>
              ))}
            </dl>
            {product && <RetailPriceStack product={product} />}
            <div className="flex flex-wrap gap-3">
              <Link href={recommendation.href} className="btn-primary">
                {recommendation.sku ? "Order matching bundles" : "View stump wire"}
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
