"use client";

import { FormEvent, KeyboardEvent, useMemo, useState } from "react";
import Link from "next/link";
import {
  DEFAULT_COVERAGE_STATE,
  US_COVERAGE_STATES,
  buildQuotePrefillHref,
  coverageDeliveryCopy,
  coverageFormatsCopy,
  coverageHeadline,
  coverageTransitCopy,
  getCoverageState,
  resolveCoverageQuery,
  type UsCoverageState,
} from "@/lib/us-coverage";
import { US_MAP_VIEWBOX, US_STATE_PATHS } from "@/lib/us-state-paths";

const STATE_BY_CODE = new Map(US_COVERAGE_STATES.map((state) => [state.code, state]));
const PATH_BY_CODE = new Map(US_STATE_PATHS.map((path) => [path.code, path]));
const SMALL_LABEL_STATES = new Set(["CT", "DC", "DE", "MA", "MD", "NH", "NJ", "RI", "VT"]);

const LABEL_NUDGE: Record<string, { dx: number; dy: number }> = {
  FL: { dx: 10, dy: 8 },
  ID: { dx: 0, dy: 12 },
  LA: { dx: -8, dy: 10 },
  MI: { dx: 16, dy: 10 },
  WV: { dx: 4, dy: 6 },
};

const LABEL_POS: Record<string, { x: number; y: number }> = {
  CT: { x: 872, y: 226 },
  DC: { x: 848, y: 304 },
  DE: { x: 852, y: 268 },
  HI: { x: 338, y: 578 },
  MA: { x: 908, y: 176 },
  MD: { x: 868, y: 286 },
  NH: { x: 902, y: 140 },
  NJ: { x: 858, y: 246 },
  RI: { x: 896, y: 204 },
  VT: { x: 798, y: 132 },
};

function fillForState(code: string, selected: string, hovered: string | null): string {
  if (code === selected) return "#111827";
  if (code === hovered) return "#228B4A";
  const state = STATE_BY_CODE.get(code);
  return state?.standardLtl ? "#1B6B3A" : "#3F7A52";
}

function labelVisible(code: string, selected: string, hovered: string | null): boolean {
  if (code === selected || code === hovered) return true;
  if (SMALL_LABEL_STATES.has(code)) return true;
  const path = PATH_BY_CODE.get(code);
  if (!path) return false;
  return Math.min(path.w, path.h) >= 24;
}

export default function NationwideCoverageMap() {
  const defaultState = getCoverageState(DEFAULT_COVERAGE_STATE)!;
  const [selected, setSelected] = useState<UsCoverageState>(defaultState);
  const [zip, setZip] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [hovered, setHovered] = useState<string | null>(null);

  const quoteHref = useMemo(
    () => buildQuotePrefillHref({ state: selected.code, zip }),
    [selected.code, zip]
  );

  function applyState(state: UsCoverageState, nextZip: string | null = null) {
    setSelected(state);
    setZip(nextZip);
    setError("");
  }

  function runLookup(raw: string) {
    const result = resolveCoverageQuery(raw);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    applyState(result.state, result.zip);
    setQuery(result.zip ?? result.state.code);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    runLookup(query);
  }

  function onStateActivate(code: string) {
    const state = getCoverageState(code);
    if (!state) return;
    applyState(state, null);
    setQuery(state.code);
  }

  function onStateKeyDown(event: KeyboardEvent<SVGPathElement>, code: string) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onStateActivate(code);
    }
  }

  return (
    <section className="nationwide-coverage py-16 lg:py-20" id="nationwide-coverage">
      <div className="container-site">
        <div className="grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)] gap-8 lg:gap-12 items-end mb-10">
          <div>
            <p className="nationwide-coverage-eyebrow mb-4">Nationwide LTL freight</p>
            <h2 className="font-display text-[2.4rem] sm:text-5xl lg:text-[3.35rem] leading-[0.92] text-[#111827] text-balance">
              We ship wire across all 50 states.
            </h2>
          </div>
          <p className="text-[#4B5563] leading-relaxed max-w-xl lg:justify-self-end">
            Bandit Wire ships galvanized single-loop bale ties, auto-tie box wire, and stand / stump / stem
            spools by LTL freight nationwide. Pick a state or enter a ZIP, then request a freight-included quote.
          </p>
        </div>

        <div className="grid lg:grid-cols-[minmax(0,1.15fr)_minmax(20rem,0.85fr)] gap-8 lg:gap-10 items-start">
          <div>
            <svg
              viewBox={US_MAP_VIEWBOX}
              role="group"
              aria-label="United States LTL delivery coverage map"
              className="w-full h-auto max-w-3xl"
            >
              {US_STATE_PATHS.map((path) => {
                const state = STATE_BY_CODE.get(path.code);
                if (!state) return null;
                const pressed = selected.code === path.code;
                return (
                  <path
                    key={path.code}
                    d={path.d}
                    fill={fillForState(path.code, selected.code, hovered)}
                    stroke="#F2F2EC"
                    strokeWidth={path.code === "DC" ? 0.6 : 0.9}
                    tabIndex={path.code === "DC" ? -1 : 0}
                    role="button"
                    aria-label={`${state.name}${state.standardLtl ? "" : ", freight quoted on request"}`}
                    aria-pressed={pressed}
                    className="nationwide-coverage-state"
                    onClick={() => onStateActivate(path.code)}
                    onKeyDown={(event) => onStateKeyDown(event, path.code)}
                    onMouseEnter={() => setHovered(path.code)}
                    onMouseLeave={() => setHovered((current) => (current === path.code ? null : current))}
                    onFocus={() => setHovered(path.code)}
                    onBlur={() => setHovered((current) => (current === path.code ? null : current))}
                  />
                );
              })}
              {US_STATE_PATHS.map((path) => {
                if (!labelVisible(path.code, selected.code, hovered)) return null;
                const nudge = LABEL_NUDGE[path.code] ?? { dx: 0, dy: 0 };
                const fixed = LABEL_POS[path.code];
                return (
                  <text
                    key={`${path.code}-label`}
                    x={fixed?.x ?? path.cx + nudge.dx}
                    y={fixed?.y ?? path.cy + nudge.dy}
                    textAnchor="middle"
                    dominantBaseline="middle"
                    className="nationwide-coverage-label"
                    fill={SMALL_LABEL_STATES.has(path.code) || path.code === "HI" ? "#111827" : "#F8FAF5"}
                    aria-hidden="true"
                  >
                    {path.code}
                  </text>
                );
              })}
              <g>
                <circle
                  cx={828}
                  cy={292}
                  r="7.5"
                  fill={fillForState("DC", selected.code, hovered)}
                  stroke="#F2F2EC"
                  strokeWidth="1"
                  tabIndex={0}
                  role="button"
                  aria-label="District of Columbia"
                  aria-pressed={selected.code === "DC"}
                  className="nationwide-coverage-state"
                  onClick={() => onStateActivate("DC")}
                  onMouseEnter={() => setHovered("DC")}
                  onMouseLeave={() => setHovered((current) => (current === "DC" ? null : current))}
                  onFocus={() => setHovered("DC")}
                  onBlur={() => setHovered((current) => (current === "DC" ? null : current))}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onStateActivate("DC");
                    }
                  }}
                />
              </g>
            </svg>
            <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#374151]">
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-[#1B6B3A]" aria-hidden />
                Lower 48 + DC standard LTL
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="inline-block h-3 w-3 rounded-sm bg-[#3F7A52]" aria-hidden />
                AK / HI freight quoted on request
              </span>
            </div>
          </div>

          <div className="nationwide-coverage-card bg-white">
            <form className="flex gap-0" onSubmit={onSubmit}>
              <label className="sr-only" htmlFor="coverage-lookup">
                State, abbreviation, or 5-digit ZIP
              </label>
              <input
                id="coverage-lookup"
                className="nationwide-coverage-input min-w-0 flex-1"
                placeholder="State, abbreviation, or ZIP"
                value={query}
                autoComplete="postal-code"
                onChange={(event) => {
                  setQuery(event.target.value);
                  if (error) setError("");
                }}
              />
              <button type="submit" className="nationwide-coverage-check">
                Check
              </button>
            </form>
            {error ? (
              <p className="mt-3 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}

            <div className="mt-6" aria-live="polite">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#1B6B3A]">
                ✓ {coverageHeadline(selected)}
              </p>
              <h3 className="font-display mt-2 text-4xl text-[#111827]">{selected.name}</h3>
              {zip ? (
                <p className="mt-1 text-sm text-[#4B5563]">
                  ZIP {zip} resolves to {selected.name}.
                </p>
              ) : null}
              <p className="mt-4 text-sm leading-relaxed text-[#374151]">{coverageTransitCopy(selected)}</p>
              <p className="mt-3 text-sm leading-relaxed text-[#374151]">{coverageDeliveryCopy()}</p>
              <p className="mt-3 text-sm leading-relaxed text-[#374151]">{coverageFormatsCopy()}</p>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3">
              <Link href={quoteHref} className="nationwide-coverage-cta">
                Get a {selected.name} delivered quote
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
