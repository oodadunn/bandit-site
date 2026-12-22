"use client";

import { formatUsdFromCents, palletUnlockNudge, quantityPresetsForSku } from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";

export default function QuantityPresets({
  product,
  quantity,
  onSelect,
  compact = false,
}: {
  product: WireSku;
  quantity: number;
  onSelect: (quantity: number) => void;
  compact?: boolean;
}) {
  const presets = quantityPresetsForSku(product);
  const nudge = palletUnlockNudge(product, quantity);

  return (
    <div className="space-y-2">
      <div className={compact ? "grid grid-cols-1 gap-2" : "grid grid-cols-1 gap-2 sm:flex sm:flex-wrap"}>
        {presets.map((preset) => {
          const active = quantity === preset.quantity;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelect(preset.quantity)}
              className={`inline-flex min-h-[44px] items-center justify-center rounded-lg border px-3.5 py-2.5 text-sm ${
                active
                  ? "border-[var(--green-accent)] bg-[var(--green-accent)] text-[var(--green-dark)]"
                  : "border-[var(--border-default)] bg-[var(--bg-primary)] text-[var(--text-primary)] hover:border-[var(--green-accent)]"
              }`}
            >
              {preset.label}
              {preset.savingsCents != null ? ` · save ${formatUsdFromCents(preset.savingsCents)}` : ""}
            </button>
          );
        })}
      </div>
      {nudge && <p className="text-xs text-[#39FF14]">{nudge}</p>}
    </div>
  );
}
