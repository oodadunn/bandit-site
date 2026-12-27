"use client";

import { useEffect, useMemo, useState } from "react";

const COLUMN_ROLES = [
  "vendor_code",
  "description",
  "price",
  "unit",
  "weight_lb",
  "finish",
  "gauge",
  "length_ft",
  "pieces_per_bundle",
  "bundles_per_pallet",
  "catalog_sku",
  "full_pallet_price",
  "under_pallet_price",
  "ignore",
] as const;

type ColumnRole = (typeof COLUMN_ROLES)[number];

type VendorOption = { id: string; name: string; contactName: string | null };

type Warning = { code: string; message: string; severity: string };

type PreviewRow = {
  id: string;
  vendorCode: string | null;
  rawDescription: string | null;
  catalogSku: string | null;
  catalogSkuSuggested: string | null;
  productType: string;
  finish: string;
  gauge: number | null;
  lengthFt: number | null;
  piecesPerBundle: number | null;
  weightLb: number | null;
  originalPrice: number;
  originalUnit: string;
  quantityTier: string;
  normalizedPricePerLb: number | null;
  freightTerms: string | null;
  warnings: Warning[];
  retailPreview: {
    impliedRetail: number;
    impliedRetailPerLb: number | null;
    currentRetail: number | null;
    currentRetailLabel: string | null;
  };
};

type Preview = {
  filename: string | null;
  layout: string;
  freightTerms: string | null;
  footnotes: string[];
  effectiveDate: string | null;
  savedMappingApplied: boolean;
  mapping: {
    sheets: Array<{ sheetName: string; headerRow: number; columns: Record<string, ColumnRole> }>;
  };
  sheets: Array<{
    name: string;
    headerRow: number;
    headers: string[];
    footnotes: string[];
    summaryNotes: string[];
  }>;
  rows: PreviewRow[];
  warnings: Warning[];
  liveRetail: {
    underPalletRetailPerLb: number;
    fullPalletRetailPerLb: number;
  };
};

function money(n: number | null | undefined, digits = 2): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `$${n.toFixed(digits)}`;
}

export default function VendorPriceSheetUploader({
  initialVendorId,
  startOpen,
}: {
  initialVendorId?: string | null;
  startOpen?: boolean;
}) {
  const [open, setOpen] = useState(Boolean(startOpen || initialVendorId));
  const [vendors, setVendors] = useState<VendorOption[]>([]);
  const [vendorId, setVendorId] = useState(initialVendorId || "");
  const [file, setFile] = useState<File | null>(null);
  const [effectiveDate, setEffectiveDate] = useState("");
  const [notes, setNotes] = useState("");
  const [saveMapping, setSaveMapping] = useState(true);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [savedMessage, setSavedMessage] = useState("");

  useEffect(() => {
    void fetch("/api/admin/pricing/mappings", { credentials: "include" })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok) {
          setVendors(data.vendors);
          if (!vendorId && data.vendors[0]?.id) setVendorId(data.vendors[0].id);
        }
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (initialVendorId) {
      setVendorId(initialVendorId);
      setOpen(true);
    }
  }, [initialVendorId]);

  const warningCount = useMemo(() => rows.reduce((sum, row) => sum + row.warnings.length, 0), [rows]);

  async function runPreview(nextMapping?: Preview["mapping"]) {
    if (!vendorId || !file) {
      setError("Select a vendor and a .xlsx or .csv file.");
      return;
    }
    setBusy(true);
    setError("");
    setSavedMessage("");
    const form = new FormData();
    form.set("vendorId", vendorId);
    form.set("file", file);
    if (nextMapping) form.set("mapping", JSON.stringify(nextMapping));
    const res = await fetch("/api/admin/pricing/upload/preview", {
      method: "POST",
      credentials: "include",
      body: form,
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to preview the sheet.");
      return;
    }
    setPreview(data.preview);
    setRows(data.preview.rows);
    if (!effectiveDate && data.preview.effectiveDate) setEffectiveDate(data.preview.effectiveDate);
  }

  async function saveSheet() {
    if (!vendorId || !file || !preview) {
      setError("Preview a vendor price sheet before saving costs.");
      return;
    }
    if (rows.length === 0) {
      setError("The preview has no mapped rows to save.");
      return;
    }
    setBusy(true);
    setError("");
    const form = new FormData();
    form.set("vendorId", vendorId);
    form.set("file", file);
    form.set("mapping", JSON.stringify(preview.mapping));
    form.set(
      "reviewedRows",
      JSON.stringify(
        rows.map((row) => ({
          id: row.id,
          catalogSku: row.catalogSku,
          finish: row.finish,
          weightLb: row.weightLb,
          freightTerms: row.freightTerms,
          gauge: row.gauge,
          lengthFt: row.lengthFt,
          piecesPerBundle: row.piecesPerBundle,
        }))
      )
    );
    form.set("effectiveDate", effectiveDate);
    form.set("notes", notes);
    form.set("saveMapping", saveMapping ? "true" : "false");
    const res = await fetch("/api/admin/pricing/upload/save", {
      method: "POST",
      credentials: "include",
      body: form,
    });
    const data = await res.json();
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to save vendor costs.");
      return;
    }
    setSavedMessage(`Saved ${data.rowCount} private vendor cost rows. Live customer retail pricing was not changed.`);
  }

  function updateMapping(sheetName: string, column: string, role: ColumnRole) {
    if (!preview) return;
    const mapping = {
      ...preview.mapping,
      sheets: preview.mapping.sheets.map((sheet) =>
        sheet.sheetName === sheetName ? { ...sheet, columns: { ...sheet.columns, [column]: role } } : sheet
      ),
    };
    setPreview({ ...preview, mapping });
    void runPreview(mapping);
  }

  function patchRow(id: string, patch: Partial<PreviewRow>) {
    setRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  if (!open) {
    return (
      <div className="card-dark flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Upload Vendor Price Sheet</h2>
          <p className="text-sm text-gray-400">Import a supplier workbook as private wholesale costs. Live retail stays unchanged.</p>
        </div>
        <button className="rounded-md bg-[#39FF14] px-3 py-2 text-sm font-bold text-black" type="button" onClick={() => setOpen(true)}>
          Upload Vendor Price Sheet
        </button>
      </div>
    );
  }

  return (
    <section className="card-dark space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white">Upload Vendor Price Sheet</h2>
          <p className="text-sm text-gray-400">
            Map columns, review warnings, then save internal vendor costs. Publishing customer retail is a separate approval.
          </p>
        </div>
        <button className="rounded-md border border-white/15 px-3 py-2 text-sm font-semibold text-white" type="button" onClick={() => setOpen(false)}>
          Close
        </button>
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm text-gray-300">
          Vendor
          <select className="input-field mt-1 text-sm" value={vendorId} onChange={(e) => setVendorId(e.target.value)}>
            <option value="">Select vendor</option>
            {vendors.map((vendor) => (
              <option key={vendor.id} value={vendor.id}>
                {vendor.name}
                {vendor.contactName ? ` · ${vendor.contactName}` : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-gray-300">
          Price sheet (.xlsx or .csv)
          <input
            className="input-field mt-1 text-sm"
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        <label className="text-sm text-gray-300">
          Effective date
          <input className="input-field mt-1 text-sm" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
        </label>
        <label className="text-sm text-gray-300">
          Notes
          <input className="input-field mt-1 text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional import notes" />
        </label>
      </div>

      <button
        className="rounded-md bg-[#39FF14] px-3 py-2 text-sm font-bold text-black disabled:opacity-50"
        type="button"
        disabled={busy}
        onClick={() => void runPreview()}
      >
        {busy ? "Reading sheet…" : "Preview column mapping"}
      </button>

      {error ? <p className="text-sm text-red-400">{error}</p> : null}
      {savedMessage ? <p className="text-sm text-[#39FF14]">{savedMessage}</p> : null}

      {preview ? (
        <div className="space-y-4">
          <p className="text-sm text-gray-300">
            Layout: {preview.layout} · {preview.sheets.length} tab{preview.sheets.length === 1 ? "" : "s"} · {rows.length} priced rows · {warningCount} warnings
            {preview.savedMappingApplied ? " · saved vendor mapping applied" : ""}
          </p>
          {preview.freightTerms ? <p className="text-sm text-amber-300">Freight note: {preview.freightTerms}</p> : null}
          {preview.footnotes.length ? (
            <ul className="list-disc pl-5 text-xs text-gray-400">
              {preview.footnotes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}

          {preview.sheets.map((sheet) => {
            const mapping = preview.mapping.sheets.find((item) => item.sheetName === sheet.name);
            return (
              <div key={sheet.name} className="space-y-2">
                <h3 className="text-sm font-bold text-white">Tab {sheet.name}</h3>
                {sheet.summaryNotes.length ? <p className="text-xs text-gray-500">Summary block: {sheet.summaryNotes.join(" · ")}</p> : null}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[36rem] text-sm">
                    <thead>
                      <tr className="text-left text-gray-400">
                        <th className="py-2">Detected column</th>
                        <th>Maps to</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sheet.headers.map((header, idx) => (
                        <tr key={`${sheet.name}-${idx}`} className="border-t border-white/5">
                          <td className="py-2 text-white">
                            {header} <span className="text-xs text-gray-500">col {idx + 1}</span>
                          </td>
                          <td>
                            <select
                              className="input-field text-sm"
                              value={mapping?.columns[String(idx)] ?? "ignore"}
                              onChange={(e) => updateMapping(sheet.name, String(idx), e.target.value as ColumnRole)}
                            >
                              {COLUMN_ROLES.map((role) => (
                                <option key={role} value={role}>
                                  {role.replace(/_/g, " ")}
                                </option>
                              ))}
                            </select>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}

          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={saveMapping} onChange={(e) => setSaveMapping(e.target.checked)} />
            Save this mapping as the default for this vendor
          </label>

          <div className="overflow-x-auto max-h-[32rem]">
            <table className="w-full min-w-[72rem] text-sm">
              <thead>
                <tr className="text-left text-gray-400">
                  <th className="py-2">Vendor code</th>
                  <th>Catalog SKU</th>
                  <th>Specs</th>
                  <th>Weight</th>
                  <th>Finish</th>
                  <th>Vendor cost</th>
                  <th>$/lb</th>
                  <th>25% GM retail</th>
                  <th>Current retail</th>
                  <th>Warnings</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-white/5 align-top text-white">
                    <td className="py-2 font-mono whitespace-nowrap">{row.vendorCode || row.rawDescription}</td>
                    <td>
                      <input
                        className="input-field w-32 text-xs"
                        value={row.catalogSku ?? ""}
                        placeholder={row.catalogSkuSuggested || "Link SKU"}
                        onChange={(e) => patchRow(row.id, { catalogSku: e.target.value.trim() || null })}
                      />
                      {row.catalogSkuSuggested && !row.catalogSku ? (
                        <button
                          type="button"
                          className="mt-1 block text-xs text-[#39FF14]"
                          onClick={() => patchRow(row.id, { catalogSku: row.catalogSkuSuggested })}
                        >
                          Use {row.catalogSkuSuggested}
                        </button>
                      ) : null}
                    </td>
                    <td className="whitespace-nowrap text-xs text-gray-300">
                      {row.gauge ?? "?"} ga · {row.lengthFt ?? "?"} ft · {row.piecesPerBundle ?? "?"} pcs
                    </td>
                    <td>
                      <input
                        className="input-field w-20 text-xs"
                        value={row.weightLb ?? ""}
                        placeholder="lb"
                        onChange={(e) => patchRow(row.id, { weightLb: e.target.value ? Number(e.target.value) : null })}
                      />
                    </td>
                    <td>
                      <select className="input-field text-xs" value={row.finish} onChange={(e) => patchRow(row.id, { finish: e.target.value })}>
                        <option value="unknown">unknown</option>
                        <option value="galvanized">galvanized</option>
                        <option value="black_annealed">black annealed</option>
                        <option value="bright">bright</option>
                        <option value="high_tensile">high tensile</option>
                      </select>
                    </td>
                    <td className="whitespace-nowrap">
                      {money(row.originalPrice, 4)}
                      {row.originalUnit}
                    </td>
                    <td>{row.normalizedPricePerLb != null ? money(row.normalizedPricePerLb, 4) : "unnormalized"}</td>
                    <td className="whitespace-nowrap">
                      {money(row.retailPreview.impliedRetail, 2)}
                      {row.retailPreview.impliedRetailPerLb != null ? ` · ${money(row.retailPreview.impliedRetailPerLb, 4)}/lb` : ""}
                    </td>
                    <td className="whitespace-nowrap text-gray-300">
                      {row.retailPreview.currentRetail != null ? money(row.retailPreview.currentRetail, 2) : "—"}
                    </td>
                    <td className="text-xs text-amber-300">
                      {row.warnings.map((warning) => (
                        <div key={warning.code}>{warning.message}</div>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-xs text-gray-500">
            Live retail comparison uses currently published under-pallet ${preview.liveRetail.underPalletRetailPerLb.toFixed(2)}/lb. Saving writes
            vendor_sku_prices only.
          </p>
          <button
            className="rounded-md bg-[#39FF14] px-3 py-2 text-sm font-bold text-black disabled:opacity-50"
            type="button"
            disabled={busy}
            onClick={() => void saveSheet()}
          >
            Save vendor costs
          </button>
        </div>
      ) : null}
    </section>
  );
}
