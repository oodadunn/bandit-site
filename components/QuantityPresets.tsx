"use client";

import { formatUsdFromCents, palletUnlockNudge, quantityPresetsForSku } from "@/lib/pricing";
import type { WireSku } from "@/lib/wire-catalog";

export default function QuantityPresets({
  product,
  quantity,
  onSelect,
}: {
  product: WireSku;
  quantity: number;
  onSelect: (quantity: number) => void;
}) {
  const presets = quantityPresetsForSku(product);
  const nudge = palletUnlockNudge(product, quantity);

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => {
          const active = quantity === preset.quantity;
          return (
            <button
              key={preset.label}
              type="button"
              onClick={() => onSelect(preset.quantity)}
              className={`px-3 py-1.5 rounded-full text-xs border ${
                active ? "border-[#39FF14] text-[#39FF14] bg-[#39FF14]/10" : "border-[#1F2937] text-gray-300"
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
