export const QUOTE_CONFIRMATION_STORAGE_KEY = "bandit-wire-quote-confirmation";

export type QuoteConfirmationItem = {
  sku: string;
  name: string;
  quantity: number;
  unitLabel: string;
  lineTotalCents: number | null;
};

export type QuoteConfirmationReceiving = "commercial_dock" | "liftgate";

export type QuoteConfirmation = {
  orderId: string | null;
  reference: string;
  email: string;
  company: string;
  customerName: string;
  items: QuoteConfirmationItem[];
  subtotalCents: number | null;
  deliveryAddress: string;
  deliveryCity: string;
  deliveryState: string;
  deliveryZip: string;
  receiving: QuoteConfirmationReceiving;
  taxExempt: boolean;
  taxExemptionId: string;
  taxExemptionState: string;
  fulfillment: "one_time" | "recurring";
  cadenceLabel: string | null;
};

export function quoteReferenceFromOrderId(orderId: string | null | undefined): string {
  const raw = (orderId ?? "").trim();
  if (!raw) return "BW-PENDING";
  const hex = raw.replace(/[^a-fA-F0-9]/g, "");
  if (hex.length >= 8) return `BW-${hex.slice(0, 8).toUpperCase()}`;
  const compact = raw.replace(/[^a-zA-Z0-9]/g, "").slice(0, 8).toUpperCase();
  return compact ? `BW-${compact}` : "BW-PENDING";
}

export function receivingLabel(receiving: QuoteConfirmationReceiving): string {
  return receiving === "liftgate" ? "Liftgate delivery" : "Loading dock";
}

export function formatDeliveryAddress(confirmation: Pick<
  QuoteConfirmation,
  "deliveryAddress" | "deliveryCity" | "deliveryState" | "deliveryZip"
>): string {
  const cityState = [confirmation.deliveryCity, confirmation.deliveryState].filter(Boolean).join(", ");
  const locality = [cityState, confirmation.deliveryZip].filter(Boolean).join(" ");
  return [confirmation.deliveryAddress, locality].filter(Boolean).join(", ");
}

export function readQuoteConfirmation(): QuoteConfirmation | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(QUOTE_CONFIRMATION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as QuoteConfirmation;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeQuoteConfirmation(confirmation: QuoteConfirmation): void {
  sessionStorage.setItem(QUOTE_CONFIRMATION_STORAGE_KEY, JSON.stringify(confirmation));
}
