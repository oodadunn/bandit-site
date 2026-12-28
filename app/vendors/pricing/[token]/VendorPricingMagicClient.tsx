"use client";

import { useMemo, useState } from "react";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";
import type {
  PortalPackagingSpec,
  PortalPriceLine,
  VendorPricingPublicView,
} from "@/lib/vendor-pricing-magic-link";

type Contact = VendorPricingPublicView["contact"];

function emptyExtraLine(): PortalPriceLine {
  return {
    id: `extra-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    family: "extra",
    sku: null,
    description: "",
    gauge: "",
    finish: "",
    unit: "",
    price: "",
    carton_price: null,
    skid_price: null,
    cartons_per_skid: null,
    stem_1800_price: null,
    stem_2000_price: null,
    notes: "",
  };
}

function fieldClass(issues: FieldIssue[], id: string) {
  return fieldControlClass(
    "mt-1 w-full rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-3 py-2 text-sm",
    issues.some((issue) => issue.id === id)
  );
}

export default function VendorPricingMagicClient({
  token,
  initialPricing,
  contact,
}: {
  token: string;
  initialPricing: VendorPricingPublicView | null;
  contact: Contact;
}) {
  const [pricing, setPricing] = useState<VendorPricingPublicView | null>(initialPricing);
  const [warehouseZips, setWarehouseZips] = useState(initialPricing?.warehouse_zips.join(", ") ?? "");
  const [leadTime, setLeadTime] = useState(initialPricing?.lead_time_days != null ? String(initialPricing.lead_time_days) : "");
  const [effectiveDate, setEffectiveDate] = useState(initialPricing?.effective_date ?? "");
  const [pricingNotes, setPricingNotes] = useState(initialPricing?.pricing_notes ?? "");
  const [missingLines, setMissingLines] = useState<PortalPriceLine[]>(initialPricing?.missing_lines ?? []);
  const [extraLines, setExtraLines] = useState<PortalPriceLine[]>([]);
  const [onFileLines, setOnFileLines] = useState<PortalPriceLine[]>(initialPricing?.on_file_lines ?? []);
  const [onFileQuery, setOnFileQuery] = useState("");
  const [onFileOpen, setOnFileOpen] = useState(true);
  const [confirmOnFile, setConfirmOnFile] = useState(false);
  const [adjustmentNote, setAdjustmentNote] = useState("");
  const [packaging, setPackaging] = useState<PortalPackagingSpec[]>(initialPricing?.packaging_specs ?? []);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialPricing ? "" : "This pricing link is invalid or has expired.");
  const [done, setDone] = useState(Boolean(initialPricing?.submitted));
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  const filteredOnFile = useMemo(() => {
    const q = onFileQuery.trim().toLowerCase();
    if (!q) return onFileLines;
    return onFileLines.filter((line) =>
      [line.sku, line.description, line.gauge, line.finish, line.unit].filter(Boolean).join(" ").toLowerCase().includes(q)
    );
  }, [onFileLines, onFileQuery]);

  function updateMissing(id: string, patch: Partial<PortalPriceLine>) {
    setMissingLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function updateOnFile(id: string, patch: Partial<PortalPriceLine>) {
    setOnFileLines((prev) => prev.map((line) => (line.id === id ? { ...line, ...patch } : line)));
  }

  function updatePackaging(family: string, patch: Partial<PortalPackagingSpec>) {
    setPackaging((prev) => prev.map((row) => (row.family === family ? { ...row, ...patch } : row)));
  }

  function submitIssues(): FieldIssue[] {
    const next: FieldIssue[] = [];
    if (!warehouseZips.trim()) {
      next.push({
        id: "warehouse_zips",
        message: "Enter at least one ship-from warehouse ZIP code",
        targetId: "vendor-pricing-warehouse-zips",
      });
    }
    const quoted =
      missingLines.some((line) => line.carton_price || line.skid_price || line.stem_1800_price || line.stem_2000_price || line.price) ||
      extraLines.some((line) => line.price || line.description) ||
      onFileLines.some((line) => line.price) ||
      Boolean(file) ||
      confirmOnFile ||
      packaging.some(
        (row) =>
          row.units_per_pallet ||
          row.pallet_length_in ||
          row.pallet_width_in ||
          row.pallet_height_in ||
          row.pallet_tare_lb ||
          row.freight_class
      );
    if (!quoted) {
      next.push({
        id: "pricing",
        message: "Add a price, confirm on-file pricing, upload a sheet, or enter pallet specs",
        targetId: "vendor-pricing-upload",
      });
    }
    return next;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextIssues = submitIssues();
    if (nextIssues.length) {
      setIssues(nextIssues);
      setError("");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setBusy(true);
    setError("");
    setIssues([]);
    const body = new FormData();
    body.set("warehouse_zips", warehouseZips);
    body.set("lead_time_days", leadTime);
    body.set("effective_date", effectiveDate);
    body.set("pricing_notes", pricingNotes);
    body.set("confirm_on_file", confirmOnFile ? "true" : "false");
    body.set("adjustment_note", adjustmentNote);
    body.set("missing_lines", JSON.stringify(missingLines));
    body.set("extra_lines", JSON.stringify(extraLines.filter((line) => line.description.trim() || line.price)));
    body.set("on_file_lines", JSON.stringify(onFileLines));
    body.set("packaging_specs", JSON.stringify(packaging));
    if (file) body.set("file", file);
    const res = await fetch(`/api/vendors/pricing/${encodeURIComponent(token)}`, { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to submit this pricing update.");
      return;
    }
    setPricing(data.pricing);
    setDone(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/bandit-circle.png" alt="Bandit Wire" width={40} height={40} className="h-10 w-10 rounded-full" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Bandit Wire</p>
              <h1 className="text-xl font-black">Vendor pricing update</h1>
            </div>
          </div>
          <a href="/" className="text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            banditwire.com
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-6 pb-16">
        {!pricing ? (
          <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
            <h2 className="text-2xl font-black">Link unavailable</h2>
            <p className="text-sm text-[var(--text-secondary)]">{error}</p>
            <p className="text-sm text-[var(--text-secondary)]">
              Contact {contact.company} at{" "}
              <a className="font-semibold text-[var(--green-accent)]" href={`mailto:${contact.quotes_email}`}>
                {contact.quotes_email}
              </a>{" "}
              or {contact.phone}. You can also email {contact.email}.
            </p>
          </section>
        ) : done ? (
          <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
            <h2 className="text-2xl font-black">Pricing received</h2>
            <p className="text-sm text-[var(--text-secondary)]">
              Thank you. Bandit Wire has your update for {pricing.vendor_name} and will review it before anything is published.
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              Questions? {contact.quotes_email} · {contact.phone}
            </p>
          </section>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
            {pricing.priority_note ? (
              <section className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-5">
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">Priority request</p>
                <p className="mt-2 text-base font-semibold">{pricing.priority_note}</p>
              </section>
            ) : null}

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-2">
              <p className="text-sm text-[var(--text-secondary)]">
                {pricing.contact_name ? `${pricing.contact_name} · ` : ""}
                {pricing.vendor_name}
              </p>
              <p className="text-sm text-[var(--text-secondary)]">
                No login required. Fill missing lines below, confirm what we already have, or upload your current sheet.
                Prefer email? Reply to {contact.quotes_email || "quotes@banditwire.com"} and Bandit Wire will map the sheet for you.
              </p>
            </section>

            <section
              id="vendor-pricing-upload"
              className="rounded-2xl border border-[var(--green-border)] bg-[var(--green-bg)] p-5 space-y-3"
            >
              <h2 className="text-lg font-black">Prefer to send your existing price sheet?</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                Upload a PDF, Excel, or CSV file. If a spreadsheet is easier to email, send it to{" "}
                {contact.quotes_email || "quotes@banditwire.com"} and we will enter it into the pricing matrix.
              </p>
              <input
                type="file"
                accept=".pdf,.xlsx,.xls,.csv,application/pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
                onChange={(event) => setFile(event.target.files?.[0] ?? null)}
                className="block w-full text-sm"
              />
              {file ? <p className="text-sm font-semibold">{file.name}</p> : null}
              <FieldError message={issues.find((issue) => issue.id === "pricing")?.message} />
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <h2 className="text-lg font-black">1. Shipping warehouse ZIPs and effective date</h2>
              <label className="block text-sm font-semibold" htmlFor="vendor-pricing-warehouse-zips">
                Ship-from warehouse ZIPs
                <input
                  id="vendor-pricing-warehouse-zips"
                  value={warehouseZips}
                  onChange={(event) => setWarehouseZips(event.target.value)}
                  placeholder="16117, 65803"
                  className={fieldClass(issues, "warehouse_zips")}
                />
                <FieldError message={issues.find((issue) => issue.id === "warehouse_zips")?.message} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm font-semibold" htmlFor="vendor-pricing-lead-time">
                  Lead time (business days)
                  <input
                    id="vendor-pricing-lead-time"
                    value={leadTime}
                    onChange={(event) => setLeadTime(event.target.value)}
                    inputMode="numeric"
                    className={fieldClass(issues, "lead_time_days")}
                  />
                </label>
                <label className="block text-sm font-semibold" htmlFor="vendor-pricing-effective-date">
                  Effective date
                  <input
                    id="vendor-pricing-effective-date"
                    type="date"
                    value={effectiveDate}
                    onChange={(event) => setEffectiveDate(event.target.value)}
                    className={fieldClass(issues, "effective_date")}
                  />
                </label>
              </div>
              <label className="block text-sm font-semibold" htmlFor="vendor-pricing-notes">
                General pricing notes
                <textarea
                  id="vendor-pricing-notes"
                  value={pricingNotes}
                  onChange={(event) => setPricingNotes(event.target.value)}
                  rows={3}
                  placeholder="Scheduled increases, freight terms, or mill notes"
                  className={fieldClass(issues, "pricing_notes")}
                />
              </label>
            </section>

            <section className="rounded-2xl border border-amber-400/40 bg-[var(--bg-card)] p-5 space-y-4">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300">Priority missing lines</p>
                <h2 className="text-lg font-black">2. Quote the gaps in a couple of minutes</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">
                  Leave a family blank if you do not carry it. Add any other SKU at the bottom of this section.
                </p>
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-black uppercase tracking-wide">Black Annealed Auto-Tie Box Wire</h3>
                {missingLines
                  .filter((line) => line.family === "box_wire")
                  .map((line) => (
                    <div key={line.id} className="rounded-xl border border-[var(--border-default)] p-3 grid gap-2 sm:grid-cols-4">
                      <p className="sm:col-span-4 text-sm font-semibold">{line.description}</p>
                      <label className="text-xs font-semibold">
                        100 lb carton price
                        <input
                          value={line.carton_price ?? ""}
                          onChange={(event) => updateMissing(line.id, { carton_price: event.target.value, price: event.target.value })}
                          inputMode="decimal"
                          className={fieldClass(issues, line.id)}
                        />
                      </label>
                      <label className="text-xs font-semibold">
                        Full-skid price
                        <input
                          value={line.skid_price ?? ""}
                          onChange={(event) => updateMissing(line.id, { skid_price: event.target.value })}
                          inputMode="decimal"
                          className={fieldClass(issues, `${line.id}-skid`)}
                        />
                      </label>
                      <label className="text-xs font-semibold">
                        Cartons / skid
                        <input
                          value={line.cartons_per_skid ?? ""}
                          onChange={(event) => updateMissing(line.id, { cartons_per_skid: event.target.value })}
                          inputMode="numeric"
                          className={fieldClass(issues, `${line.id}-cartons`)}
                        />
                      </label>
                    </div>
                  ))}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-black uppercase tracking-wide">Black Annealed Stand / Stump / Tall Stem Wire</h3>
                {missingLines
                  .filter((line) => line.family === "stand_wire")
                  .map((line) => (
                    <div key={line.id} className="rounded-xl border border-[var(--border-default)] p-3 grid gap-2 sm:grid-cols-3">
                      <p className="sm:col-span-3 text-sm font-semibold">{line.description}</p>
                      <label className="text-xs font-semibold">
                        1,800 lb stem price
                        <input
                          value={line.stem_1800_price ?? ""}
                          onChange={(event) => updateMissing(line.id, { stem_1800_price: event.target.value, price: event.target.value })}
                          inputMode="decimal"
                          className={fieldClass(issues, line.id)}
                        />
                      </label>
                      <label className="text-xs font-semibold">
                        2,000 lb stem price
                        <input
                          value={line.stem_2000_price ?? ""}
                          onChange={(event) => updateMissing(line.id, { stem_2000_price: event.target.value })}
                          inputMode="decimal"
                          className={fieldClass(issues, `${line.id}-2000`)}
                        />
                      </label>
                    </div>
                  ))}
              </div>

              <div className="space-y-3">
                <h3 className="text-sm font-black uppercase tracking-wide">Double-Loop Bale Ties</h3>
                {missingLines
                  .filter((line) => line.family === "double_loop")
                  .map((line) => (
                    <div key={line.id} className="rounded-xl border border-[var(--border-default)] p-3 grid gap-2 sm:grid-cols-3">
                      <p className="sm:col-span-2 text-sm font-semibold">{line.description}</p>
                      <label className="text-xs font-semibold">
                        Bundle price
                        <input
                          value={line.price ?? ""}
                          onChange={(event) => updateMissing(line.id, { price: event.target.value })}
                          inputMode="decimal"
                          className={fieldClass(issues, line.id)}
                        />
                      </label>
                    </div>
                  ))}
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-sm font-black uppercase tracking-wide">Additional line items</h3>
                  <button
                    type="button"
                    onClick={() => setExtraLines((prev) => [...prev, emptyExtraLine()])}
                    className="rounded-lg border border-[var(--border-default)] px-3 py-2 text-sm font-semibold"
                  >
                    Add Line Item
                  </button>
                </div>
                {extraLines.map((line) => (
                  <div key={line.id} className="rounded-xl border border-[var(--border-default)] p-3 grid gap-2 sm:grid-cols-4">
                    <label className="text-xs font-semibold sm:col-span-2">
                      Description
                      <input
                        value={line.description}
                        onChange={(event) =>
                          setExtraLines((prev) => prev.map((row) => (row.id === line.id ? { ...row, description: event.target.value } : row)))
                        }
                        className={fieldClass(issues, line.id)}
                      />
                    </label>
                    <label className="text-xs font-semibold">
                      Unit
                      <input
                        value={line.unit ?? ""}
                        onChange={(event) =>
                          setExtraLines((prev) => prev.map((row) => (row.id === line.id ? { ...row, unit: event.target.value } : row)))
                        }
                        placeholder="/bndl, /cwt, /box"
                        className={fieldClass(issues, `${line.id}-unit`)}
                      />
                    </label>
                    <label className="text-xs font-semibold">
                      Price
                      <input
                        value={line.price ?? ""}
                        onChange={(event) =>
                          setExtraLines((prev) => prev.map((row) => (row.id === line.id ? { ...row, price: event.target.value } : row)))
                        }
                        inputMode="decimal"
                        className={fieldClass(issues, `${line.id}-price`)}
                      />
                    </label>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <button type="button" onClick={() => setOnFileOpen((open) => !open)} className="flex w-full items-center justify-between text-left">
                <div>
                  <h2 className="text-lg font-black">3. Pricing currently on file</h2>
                  <p className="text-sm text-[var(--text-secondary)]">{pricing.on_file_label}</p>
                </div>
                <span className="text-sm font-semibold">{onFileOpen ? "Hide" : "Show"}</span>
              </button>
              {onFileOpen ? (
                <>
                  <p
                    className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${
                      pricing.on_file_status === "approved"
                        ? "bg-[#39FF14]/15 text-[#39FF14]"
                        : pricing.on_file_status === "benchmark"
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-white/10 text-[var(--text-secondary)]"
                    }`}
                  >
                    {pricing.on_file_label}
                  </p>
                  <label className="flex items-start gap-2 text-sm font-semibold">
                    <input
                      type="checkbox"
                      checked={confirmOnFile}
                      onChange={(event) => setConfirmOnFile(event.target.checked)}
                      className="mt-1"
                    />
                    Confirm on-file prices are current
                  </label>
                  <label className="block text-sm font-semibold">
                    Across-the-board adjustment note
                    <input
                      value={adjustmentNote}
                      onChange={(event) => setAdjustmentNote(event.target.value)}
                      placeholder="+$2/cwt on 1/4/2027"
                      className={fieldClass(issues, "adjustment_note")}
                    />
                  </label>
                  <input
                    value={onFileQuery}
                    onChange={(event) => setOnFileQuery(event.target.value)}
                    placeholder="Search on-file SKUs"
                    className={fieldClass(issues, "on_file_search")}
                  />
                  {filteredOnFile.length === 0 ? (
                    <p className="text-sm text-[var(--text-secondary)]">No matching on-file prices for this vendor.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="min-w-full text-left text-sm">
                        <thead className="text-xs uppercase tracking-wide text-[var(--text-tertiary)]">
                          <tr>
                            <th className="px-2 py-2">SKU / description</th>
                            <th className="px-2 py-2">Unit</th>
                            <th className="px-2 py-2">Price</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOnFile.map((line) => (
                            <tr key={line.id} className="border-t border-[var(--border-default)]">
                              <td className="px-2 py-2">
                                <p className="font-semibold">{line.sku || line.description}</p>
                                {line.sku ? <p className="text-xs text-[var(--text-secondary)]">{line.description}</p> : null}
                              </td>
                              <td className="px-2 py-2">{line.unit || "—"}</td>
                              <td className="px-2 py-2">
                                <input
                                  value={line.price ?? ""}
                                  onChange={(event) => updateOnFile(line.id, { price: event.target.value })}
                                  inputMode="decimal"
                                  className="w-28 rounded-lg border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </>
              ) : null}
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <h2 className="text-lg font-black">4. LTL pallet and freight specs</h2>
              <p className="text-sm text-[var(--text-secondary)]">
                These specs help Bandit Wire quote Priority1 LTL. Skip any family you do not carry.
              </p>
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="uppercase tracking-wide text-[var(--text-tertiary)]">
                    <tr>
                      <th className="px-2 py-2">Family</th>
                      <th className="px-2 py-2">Units/Pallet</th>
                      <th className="px-2 py-2">L × W × H (in)</th>
                      <th className="px-2 py-2">Tare (lb)</th>
                      <th className="px-2 py-2">Class</th>
                      <th className="px-2 py-2">NMFC Item</th>
                      <th className="px-2 py-2">NMFC Sub</th>
                      <th className="px-2 py-2">Stackable</th>
                    </tr>
                  </thead>
                  <tbody>
                    {packaging.map((row) => (
                      <tr key={row.family} className="border-t border-[var(--border-default)] align-top">
                        <td className="px-2 py-2 font-semibold">{row.label}</td>
                        <td className="px-2 py-2">
                          <input
                            value={row.units_per_pallet}
                            onChange={(event) => updatePackaging(row.family, { units_per_pallet: event.target.value })}
                            className="w-16 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <div className="flex gap-1">
                            <input
                              value={row.pallet_length_in}
                              onChange={(event) => updatePackaging(row.family, { pallet_length_in: event.target.value })}
                              placeholder="L"
                              className="w-12 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-1 py-1"
                            />
                            <input
                              value={row.pallet_width_in}
                              onChange={(event) => updatePackaging(row.family, { pallet_width_in: event.target.value })}
                              placeholder="W"
                              className="w-12 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-1 py-1"
                            />
                            <input
                              value={row.pallet_height_in}
                              onChange={(event) => updatePackaging(row.family, { pallet_height_in: event.target.value })}
                              placeholder="H"
                              className="w-12 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-1 py-1"
                            />
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.pallet_tare_lb}
                            onChange={(event) => updatePackaging(row.family, { pallet_tare_lb: event.target.value })}
                            className="w-16 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.freight_class}
                            onChange={(event) => updatePackaging(row.family, { freight_class: event.target.value })}
                            className="w-16 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.nmfc_item_code}
                            onChange={(event) => updatePackaging(row.family, { nmfc_item_code: event.target.value })}
                            className="w-20 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            value={row.nmfc_sub_code}
                            onChange={(event) => updatePackaging(row.family, { nmfc_sub_code: event.target.value })}
                            className="w-14 rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <select
                            value={row.is_stackable}
                            onChange={(event) =>
                              updatePackaging(row.family, { is_stackable: event.target.value as PortalPackagingSpec["is_stackable"] })
                            }
                            className="rounded border border-[var(--border-input)] bg-[var(--bg-input)] px-2 py-1"
                          >
                            <option value="">Skip</option>
                            <option value="yes">Yes</option>
                            <option value="no">No</option>
                          </select>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            {error ? <p className="text-sm text-red-500">{error}</p> : null}
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-[#39FF14] px-4 py-3 text-base font-black text-black disabled:opacity-50"
            >
              {busy ? "Submitting…" : "Submit pricing update"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
