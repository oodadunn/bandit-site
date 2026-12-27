"use client";

import { useEffect, useMemo, useState } from "react";

type Cell = {
  vendorId: string;
  vendorName: string;
  vendorCode: string | null;
  originalPrice: number;
  originalUnit: string;
  normalizedPricePerLb: number | null;
};

type Row = {
  key: string;
  catalogSku: string | null;
  productType: string;
  finish: string;
  gauge: number | null;
  lengthFt: number | null;
  piecesPerBundle: number | null;
  cells: Cell[];
};

type Vendor = { id: string; name: string };

function money(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `$${n.toFixed(digits)}`;
}

export default function VendorCostComparison() {
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  async function load() {
    const res = await fetch("/api/admin/pricing/compare", { credentials: "include" });
    if (res.status === 401) {
      window.location.href = "/admin?next=/admin/pricing";
      return;
    }
    const data = await res.json();
    if (!data.ok) {
      setError(data.error || "Unable to load vendor cost comparison.");
      return;
    }
    setVendors(data.vendors);
    setRows(data.rows);
  }

  useEffect(() => {
    void load();
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.catalogSku, row.productType, row.finish, String(row.gauge ?? ""), String(row.lengthFt ?? ""), row.key]
        .join(" ")
        .toLowerCase()
        .includes(q)
    );
  }, [rows, query]);

  return (
    <section className="card-dark space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Side-by-Side Vendor Cost Comparison</h2>
          <p className="text-sm text-gray-400">Compare private wholesale costs and implied $/lb across suppliers on matching specs.</p>
        </div>
        <button className="rounded-md border border-white/15 px-3 py-2 text-sm font-semibold text-white" type="button" onClick={() => void load()}>
          Refresh comparison
        </button>
      </div>
      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      <input className="input-field max-w-xs text-sm" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search specs or SKU" />
      {rows.length === 0 ? (
        <p className="text-sm text-gray-400">No active vendor cost rows yet. Upload a price sheet to compare suppliers.</p>
      ) : (
        <div className="overflow-x-auto max-h-[32rem]">
          <table className="w-full min-w-[48rem] text-sm">
            <thead>
              <tr className="text-left text-gray-400">
                <th className="py-2">Spec</th>
                {vendors.map((vendor) => (
                  <th key={vendor.id}>{vendor.name}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map((row) => (
                <tr key={row.key} className="border-t border-white/5 align-top text-white">
                  <td className="py-2">
                    <div className="font-mono">{row.catalogSku || "Unlinked"}</div>
                    <div className="text-xs text-gray-400">
                      {row.gauge ?? "?"} ga · {row.lengthFt ?? "?"} ft · {row.piecesPerBundle ?? "?"} pcs · {row.finish} · {row.productType}
                    </div>
                  </td>
                  {vendors.map((vendor) => {
                    const cell = row.cells.find((item) => item.vendorId === vendor.id);
                    return (
                      <td key={vendor.id} className="py-2 whitespace-nowrap">
                        {cell ? (
                          <>
                            <div>
                              {money(cell.originalPrice, 4)}
                              {cell.originalUnit}
                            </div>
                            <div className="text-xs text-gray-400">
                              {cell.normalizedPricePerLb != null ? `${money(cell.normalizedPricePerLb, 4)}/lb` : "unnormalized"}
                            </div>
                          </>
                        ) : (
                          <span className="text-gray-500">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
