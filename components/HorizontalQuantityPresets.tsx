"use client";

import { horizontalQuantityPresets } from "@/lib/horizontal-retail";

export default function HorizontalQuantityPresets({
  sku,
  quantity,
  onSelect,
  compact = false,
}: {
  sku: string;
  quantity: number;
  onSelect: (quantity: number) => void;
  compact?: boolean;
}) {
  const presets = horizontalQuantityPresets(sku);
  if (!presets.length) return null;
  return (
    <div className={`flex flex-wrap gap-2 ${compact ? "" : "mt-2"}`}>
      {presets.map((preset) => (
        <button
          key={preset.quantity}
          type="button"
          onClick={() => onSelect(preset.quantity)}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-lg border px-3 py-2 text-xs font-semibold ${
            quantity === preset.quantity
              ? "border-[var(--green-accent)] bg-[var(--green-accent)] text-[var(--green-dark)]"
              : "border-[var(--border-default)] text-[var(--text-primary)]"
          }`}
        >
          {preset.label}
        </button>
      ))}
    </div>
  );
}
