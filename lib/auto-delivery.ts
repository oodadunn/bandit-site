export const AUTO_DELIVERY_CADENCES = [
  { id: "biweekly", label: "Bi-Weekly" },
  { id: "monthly", label: "Monthly" },
  { id: "quarterly", label: "Quarterly" },
  { id: "custom", label: "Custom" },
] as const;

export type AutoDeliveryCadence = (typeof AUTO_DELIVERY_CADENCES)[number]["id"];

export const AUTO_DELIVERY_COPY = {
  reminder:
    "Bandit Wire emails you 1 week before every shipment so you can postpone with one click. If you do nothing, the order ships automatically using your saved card or ACH.",
  paymentPending:
    "Saved card and ACH billing activate after Bandit Wire LLC Stripe keys are added. Until then, recurring requests are confirmed by our team before the first shipment.",
} as const;
