import {
  ALL_OEM_VERTICALS,
  OEM_HORIZONTAL,
  type OemHorizontalRow,
  type OemVerticalRow,
} from "@/lib/oem-compatibility";
import { getWireSku, type WireSku } from "@/lib/wire-catalog";
import { resolveBanditSku } from "@/lib/bandit-sku";

export function oemVerticalsForManufacturer(manufacturer: string): OemVerticalRow[] {
  return ALL_OEM_VERTICALS.filter((row) => row.manufacturer === manufacturer);
}

export function oemHorizontalsForManufacturer(manufacturer: string): OemHorizontalRow[] {
  return OEM_HORIZONTAL.filter((row) => row.manufacturer === manufacturer);
}

export function skusForOemRows(rows: OemVerticalRow[]): WireSku[] {
  const ids = new Set(rows.flatMap((row) => row.orderSkus ?? []));
  return [...ids].map((sku) => getWireSku(sku)).filter((sku): sku is WireSku => Boolean(sku));
}

export function oemBrandPathsForSku(sku: string): { href: string; label: string }[] {
  const canonical = resolveBanditSku(sku) ?? sku;
  const manufacturers = new Set(
    ALL_OEM_VERTICALS.filter((row) => row.orderSkus?.some((item) => (resolveBanditSku(item) ?? item) === canonical)).map((row) => row.manufacturer)
  );
  const slugByManufacturer: Record<string, string> = {
    "Max-Pak": "/balers/max-pak",
    Marathon: "/balers/marathon",
    PTR: "/balers/ptr",
    "Cram-A-Lot": "/balers/cram-a-lot",
    BACE: "/balers/bace",
  };
  return [...manufacturers]
    .map((manufacturer) => ({
      href: slugByManufacturer[manufacturer],
      label: `${manufacturer} compatibility`,
    }))
    .filter((row) => Boolean(row.href));
}
