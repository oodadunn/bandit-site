"use client";

import { useState } from "react";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

type CurrentRates = {
  fullPalletPerLb: number | null;
  underPalletPerLb: number | null;
  stumpPerSpool: number | null;
  boxPer100lb: number | null;
  effectiveDate: string | null;
};

export default function VendorPricingClient({
  token,
  vendorName,
  contactName,
  current,
}: {
  token: string;
  vendorName: string;
  contactName: string | null;
  current: CurrentRates;
}) {
  const [fullPalletPerLb, setFullPalletPerLb] = useState(current.fullPalletPerLb?.toString() ?? "");
  const [underPalletPerLb, setUnderPalletPerLb] = useState(current.underPalletPerLb?.toString() ?? "");
  const [stumpPerSpool, setStumpPerSpool] = useState(current.stumpPerSpool?.toString() ?? "");
  const [boxPer100lb, setBoxPer100lb] = useState(current.boxPer100lb?.toString() ?? "");
  const [effectiveDate, setEffectiveDate] = useState(current.effectiveDate ?? "");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>("");
  const [status, setStatus] = useState<"idle" | "saving" | "done" | "error">("idle");
  const [message, setMessage] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  function pricingIssues(): FieldIssue[] {
    if (file || fullPalletPerLb.trim() || underPalletPerLb.trim() || stumpPerSpool.trim() || boxPer100lb.trim()) {
      return [];
    }
    return [
      {
        id: "rates",
        message: "Enter at least one rate or upload a CSV or Excel rate sheet",
        targetId: "vendor-pricing-full-pallet",
      },
    ];
  }

  async function parseFile(next: File) {
    setFile(next);
    const form = new FormData();
    form.set("token", token);
    form.set("file", next);
    const res = await fetch("/api/vendor-pricing/preview", { method: "POST", body: form });
    const data = await res.json();
    if (!data.ok) {
      setPreview(data.error || "Unable to parse that sheet.");
      return;
    }
    const p = data.preview as {
      fullPalletPerLb: number | null;
      underPalletPerLb: number | null;
      stumpPerSpool: number | null;
      boxPer100lb: number | null;
      effectiveDate: string | null;
      skuCount: number;
    };
    if (p.fullPalletPerLb != null) setFullPalletPerLb(String(p.fullPalletPerLb));
    if (p.underPalletPerLb != null) setUnderPalletPerLb(String(p.underPalletPerLb));
    if (p.stumpPerSpool != null) setStumpPerSpool(String(p.stumpPerSpool));
    if (p.boxPer100lb != null) setBoxPer100lb(String(p.boxPer100lb));
    if (p.effectiveDate) setEffectiveDate(p.effectiveDate);
    setPreview(
      `Parsed ${next.name}: full pallet ${p.fullPalletPerLb ?? "—"} /lb, under pallet ${p.underPalletPerLb ?? "—"} /lb, ${p.skuCount} SKU rows.`
    );
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const nextIssues = pricingIssues();
    if (nextIssues.length) {
      setIssues(nextIssues);
      setStatus("idle");
      setMessage("");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setStatus("saving");
    setMessage("");
    const form = new FormData();
    form.set("token", token);
    form.set("fullPalletPerLb", fullPalletPerLb);
    form.set("underPalletPerLb", underPalletPerLb);
    form.set("stumpPerSpool", stumpPerSpool);
    form.set("boxPer100lb", boxPer100lb);
    form.set("effectiveDate", effectiveDate);
    form.set("notes", notes);
    if (file) form.set("file", file);
    const res = await fetch("/api/vendor-pricing/submit", { method: "POST", body: form });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      setStatus("error");
      setMessage(data.error || "Unable to submit pricing.");
      return;
    }
    setStatus("done");
    setMessage("Thanks. Your rates were sent to Bandit Wire for review.");
  }

  return (
    <div className="bg-[#0A0A0A] py-12">
      <div className="container-site max-w-xl">
        <div className="badge-green mb-4">Vendor pricing</div>
        <h1 className="text-3xl font-black text-white mb-2">{vendorName}</h1>
        <p className="text-gray-400 mb-8">
          {contactName ? `${contactName} · ` : ""}
          Update your single-loop rates. No account or password is required.
        </p>

        {status === "done" ? (
          <div className="card-dark">
            <p className="text-white font-semibold">{message}</p>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="space-y-5" noValidate>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="block" htmlFor="vendor-pricing-full-pallet">
                <span className="input-label">Full Pallet $/lb</span>
                <input
                  id="vendor-pricing-full-pallet"
                  className={fieldControlClass("input-field", issues.some((issue) => issue.id === "rates"))}
                  inputMode="decimal"
                  value={fullPalletPerLb}
                  onChange={(e) => {
                    setFullPalletPerLb(e.target.value);
                    setIssues((prev) => prev.filter((issue) => issue.id !== "rates"));
                  }}
                />
                <FieldError message={issues.find((issue) => issue.id === "rates")?.message} />
              </label>
              <label className="block" htmlFor="vendor-pricing-under-pallet">
                <span className="input-label">Under-Pallet $/lb</span>
                <input
                  id="vendor-pricing-under-pallet"
                  className={fieldControlClass("input-field", issues.some((issue) => issue.id === "rates"))}
                  inputMode="decimal"
                  value={underPalletPerLb}
                  onChange={(e) => {
                    setUnderPalletPerLb(e.target.value);
                    setIssues((prev) => prev.filter((issue) => issue.id !== "rates"));
                  }}
                />
                <FieldError message={issues.find((issue) => issue.id === "rates")?.message} />
              </label>
              <label className="block">
                <span className="input-label">Stump / Spool ($/spool)</span>
                <input className="input-field" inputMode="decimal" value={stumpPerSpool} onChange={(e) => setStumpPerSpool(e.target.value)} />
              </label>
              <label className="block">
                <span className="input-label">100-lb Box Wire ($/box)</span>
                <input className="input-field" inputMode="decimal" value={boxPer100lb} onChange={(e) => setBoxPer100lb(e.target.value)} />
              </label>
            </div>
            <label className="block">
              <span className="input-label">Effective date</span>
              <input className="input-field" type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
            </label>
            <label className="block">
              <span className="input-label">Notes (optional)</span>
              <textarea className="input-field min-h-[88px]" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <div
              className={`card-dark border-dashed ${dragOver ? "border-[#39FF14]" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const next = e.dataTransfer.files?.[0];
                if (next) void parseFile(next);
              }}
            >
              <p className="text-sm text-gray-300 mb-3">Drag and drop a CSV or Excel rate sheet, or choose a file.</p>
              <input
                type="file"
                accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={(e) => {
                  const next = e.target.files?.[0];
                  if (next) void parseFile(next);
                }}
              />
              {preview && <p className="text-xs text-[#39FF14] mt-3">{preview}</p>}
            </div>
            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            {message && <p className="text-sm text-red-400">{message}</p>}
            <button className="btn-primary w-full" type="submit" disabled={status === "saving"}>
              {status === "saving" ? "Submitting…" : "Submit update"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
