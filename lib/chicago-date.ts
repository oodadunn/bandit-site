/**
 * Calendar dates in America/Chicago (Central Time).
 * Used for published retail "today" so a UTC evening does not flip the live sheet early.
 */

export const ADMIN_PRICING_TIME_ZONE = "America/Chicago";

export function isoDateInTimeZone(date: Date = new Date(), timeZone = ADMIN_PRICING_TIME_ZONE): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function todayInChicago(now: Date = new Date()): string {
  return isoDateInTimeZone(now, ADMIN_PRICING_TIME_ZONE);
}

export function formatChicagoDateLabel(isoDate: string | null | undefined): string {
  if (!isoDate) return "Fallback catalog";
  const [year, month, day] = isoDate.split("-").map((part) => Number(part));
  if (!year || !month || !day) return isoDate;
  const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat("en-US", {
    timeZone: ADMIN_PRICING_TIME_ZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(utcNoon);
}
