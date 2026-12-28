export const LAST_ORDER_STORAGE_KEY = "bandit-wire-last-order";

export type LastOrderLine = { sku: string; quantity: number };

export type LastOrderSnapshot = {
  lines: LastOrderLine[];
  fulfillment?: "one_time" | "recurring" | string;
  cadence?: string;
  customWeeks?: number;
  customCadence?: string;
  customer_name?: string;
  company?: string;
  email?: string;
  phone?: string;
  delivery_address?: string;
  delivery_city?: string;
  delivery_state?: string;
  delivery_zip?: string;
  equipment_make?: string;
  equipment_model?: string;
  customer_notes?: string;
  receiving?: "commercial_dock" | "liftgate" | string;
  residential_delivery?: boolean;
  limited_access?: boolean;
  delivery_appointment?: boolean;
  inside_delivery?: boolean;
  savedAt?: string;
};

export function readLastOrder(): LastOrderSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(LAST_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as LastOrderSnapshot;
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLastOrder(snapshot: LastOrderSnapshot): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(
    LAST_ORDER_STORAGE_KEY,
    JSON.stringify({ ...snapshot, savedAt: snapshot.savedAt ?? new Date().toISOString() })
  );
}
