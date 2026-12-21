export const AUTO_DELIVERY_CADENCES = [
  { id: "biweekly", label: "Bi-Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
  { id: "custom", label: "Custom" },
] as const;

export type AutoDeliveryCadence = (typeof AUTO_DELIVERY_CADENCES)[number]["id"];

export type RecurringInterval = {
  interval: "week" | "month";
  interval_count: number;
};

export const AUTO_DELIVERY_COPY = {
  reminder:
    "Bandit Wire emails you 1 week before every shipment so you can postpone or skip with one click. If you do nothing, the order ships automatically on the confirmed cadence.",
  paymentReady:
    "Recurring auto-delivery can run Bi-Weekly, Monthly, Quarterly, or Custom. You will receive a reminder 1 week before every future shipment with a 1-click postpone or skip option.",
  checkoutReminder:
    "Bandit Wire emails you 1 week before every shipment so you can postpone or skip with one click. If you do nothing, the order ships automatically using your saved card or ACH.",
  checkoutPaymentReady:
    "Recurring auto-delivery saves a card or ACH Direct Debit payment method in Stripe. You will receive a reminder 1 week before every future shipment with a 1-click postpone or skip option.",
} as const;

export function resolveRecurringInterval(
  cadence: string | null | undefined,
  customWeeks?: number | null
): RecurringInterval | null {
  switch (cadence) {
    case "biweekly":
      return { interval: "week", interval_count: 2 };
    case "monthly":
      return { interval: "month", interval_count: 1 };
    case "quarterly":
      return { interval: "month", interval_count: 3 };
    case "custom": {
      const weeks = Math.floor(Number(customWeeks));
      if (!Number.isFinite(weeks) || weeks < 1 || weeks > 12) return null;
      return { interval: "week", interval_count: weeks };
    }
    default:
      return null;
  }
}

export function cadenceLabel(cadence: string | null | undefined, customWeeks?: number | null): string {
  if (cadence === "custom" && customWeeks) return `Every ${customWeeks} week${customWeeks === 1 ? "" : "s"}`;
  const match = AUTO_DELIVERY_CADENCES.find((c) => c.id === cadence);
  return match?.label ?? cadence ?? "Recurring";
}
