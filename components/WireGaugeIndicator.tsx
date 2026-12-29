import {
  formatGaugeMark,
  gaugeBarDisplayPx,
  gaugeDiameterLabel,
  gaugeStrokeWidth,
  normalizeGauge,
} from "@/lib/wire-gauge";

type Props = {
  gauge: number | string;
  showLabel?: boolean;
  showDiameter?: boolean;
  className?: string;
  barWidth?: number;
  alignLabel?: boolean;
};

export default function WireGaugeIndicator({
  gauge,
  showLabel = true,
  showDiameter = false,
  className = "",
  barWidth = 28,
  alignLabel = false,
}: Props) {
  const value = normalizeGauge(gauge);
  const stroke = gaugeStrokeWidth(gauge);
  const barHeight = gaugeBarDisplayPx(gauge);
  const label = formatGaugeMark(gauge);
  const diameter = gaugeDiameterLabel(gauge);
  const title = diameter
    ? `${label}: lower gauge is thicker wire · ${diameter} steel diameter`
    : `${label}: lower gauge is thicker wire`;

  return (
    <span
      className={`inline-flex items-center gap-2 align-middle text-current ${className}`}
      title={title}
      data-gauge-stroke={stroke}
    >
      {showLabel && (
        <span
          className={`font-semibold tracking-[0.08em] text-[0.8em] uppercase whitespace-nowrap ${
            alignLabel ? "inline-block min-w-[3.4rem]" : ""
          }`}
        >
          {label}
        </span>
      )}
      <span
        aria-hidden="true"
        className="inline-block shrink-0 bg-current"
        style={{ width: barWidth, height: barHeight }}
      />
      {showDiameter && diameter && (
        <span className="text-[0.75em] text-[var(--text-tertiary)] whitespace-nowrap">{diameter}</span>
      )}
      {value == null ? <span className="sr-only">{String(gauge)}</span> : null}
    </span>
  );
}
