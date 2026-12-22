"use client";

type Props = {
  quantity: number;
  onDecrement: () => void;
  onIncrement: () => void;
};

export default function QuantityStepper({ quantity, onDecrement, onIncrement }: Props) {
  return (
    <div className="inline-flex flex-nowrap items-center gap-1 shrink-0">
      <button
        type="button"
        className="btn-secondary min-h-[44px] min-w-[44px] px-3 py-2 text-base"
        onClick={onDecrement}
        aria-label="Decrease quantity"
      >
        −
      </button>
      <span className="text-sm text-[var(--text-primary)] w-8 text-center tabular-nums">{quantity}</span>
      <button
        type="button"
        className="btn-secondary min-h-[44px] min-w-[44px] px-3 py-2 text-base"
        onClick={onIncrement}
        aria-label="Increase quantity"
      >
        +
      </button>
    </div>
  );
}
