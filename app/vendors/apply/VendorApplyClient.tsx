"use client";

import { useEffect, useMemo, useState } from "react";
import { BRAND } from "@/lib/brand";
import {
  VENDOR_ACH_FOLLOW_UP_NOTICE,
  VENDOR_CHECK_REMITTANCE_NOTICE,
  VENDOR_DEFAULT_PAYMENT_TERMS,
  VENDOR_OTHER_PAYMENT_TERMS,
  VENDOR_PAYMENT_TERMS,
  VENDOR_PRODUCT_LINES,
  VENDOR_REMITTANCE_METHOD_LABELS,
  VENDOR_REMITTANCE_METHODS,
  isAchRemittanceMethod,
  isCheckRemittanceMethod,
  isStandardVendorPaymentTerms,
  normalizeRemittanceMethod,
} from "@/lib/vendor-onboarding-shared";

const emptyForm = {
  legal_name: "",
  dba_name: "",
  contact_name: "",
  email: "",
  phone: "",
  remit_email: "",
  payment_terms: VENDOR_DEFAULT_PAYMENT_TERMS,
  requested_payment_terms: "",
  remittance_method: "ACH",
  remit_street: "",
  remit_city: "",
  remit_state: "",
  remit_zip: "",
  warehouse_zips: "",
  lead_time_days: "",
  product_lines: [] as string[],
  w9_via_mercury: false,
};

function paymentTermsChoice(value: string): string {
  return isStandardVendorPaymentTerms(value) ? value : VENDOR_OTHER_PAYMENT_TERMS;
}

export default function VendorApplyClient({ token }: { token: string | null }) {
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [submittedMethod, setSubmittedMethod] = useState("ACH");

  useEffect(() => {
    if (!token) return;
    void fetch(`/api/vendors/apply?token=${encodeURIComponent(token)}`)
      .then((res) => res.json())
      .then((data) => {
        if (!data.ok || !data.invite) return;
        const invitedTerms = String(data.invite.payment_terms || VENDOR_DEFAULT_PAYMENT_TERMS);
        setForm((prev) => ({
          ...prev,
          legal_name: data.invite.legal_name || prev.legal_name,
          dba_name: data.invite.dba_name || "",
          contact_name: data.invite.contact_name || "",
          email: data.invite.email || "",
          phone: data.invite.phone || "",
          remit_email: data.invite.remit_email || "",
          payment_terms: paymentTermsChoice(invitedTerms),
          requested_payment_terms: isStandardVendorPaymentTerms(invitedTerms) ? "" : invitedTerms,
          remittance_method: normalizeRemittanceMethod(data.invite.remittance_method) || prev.remittance_method,
          warehouse_zips: Array.isArray(data.invite.warehouse_zips) ? data.invite.warehouse_zips.join(", ") : "",
          lead_time_days: data.invite.lead_time_days != null ? String(data.invite.lead_time_days) : prev.lead_time_days,
          product_lines: Array.isArray(data.invite.product_lines) ? data.invite.product_lines : [],
        }));
      })
      .catch(() => undefined);
  }, [token]);

  const selectedCheck = isCheckRemittanceMethod(form.remittance_method);
  const selectedOtherTerms = form.payment_terms === VENDOR_OTHER_PAYMENT_TERMS;
  const remittanceNotice = selectedCheck ? VENDOR_CHECK_REMITTANCE_NOTICE : VENDOR_ACH_FOLLOW_UP_NOTICE;

  const canSubmit = useMemo(() => {
    const otherTermsReady = !selectedOtherTerms || Boolean(form.requested_payment_terms.trim());
    const checkAddressReady =
      !selectedCheck ||
      Boolean(form.remit_street.trim() && form.remit_city.trim() && form.remit_state.trim() && form.remit_zip.trim());
    return Boolean(
      form.legal_name.trim() &&
        form.contact_name.trim() &&
        form.email.trim() &&
        form.phone.trim() &&
        form.remit_email.trim() &&
        form.warehouse_zips.trim() &&
        form.lead_time_days.trim() &&
        form.product_lines.length &&
        otherTermsReady &&
        checkAddressReady &&
        (file || form.w9_via_mercury)
    );
  }, [file, form, selectedCheck, selectedOtherTerms]);

  function toggleLine(line: string) {
    setForm((prev) => ({
      ...prev,
      product_lines: prev.product_lines.includes(line)
        ? prev.product_lines.filter((item) => item !== line)
        : [...prev.product_lines, line],
    }));
  }

  function takeFile(next: File | null) {
    if (!next) return;
    if (next.size > 10 * 1024 * 1024) {
      setError("W-9 PDF must be 10MB or smaller.");
      return;
    }
    if (next.type && next.type !== "application/pdf" && !next.name.toLowerCase().endsWith(".pdf")) {
      setError("W-9 upload must be a PDF.");
      return;
    }
    setError("");
    setFile(next);
    setForm((prev) => ({ ...prev, w9_via_mercury: false }));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const paymentTerms = selectedOtherTerms ? form.requested_payment_terms.trim() : form.payment_terms;
    const body = new FormData();
    if (token) body.set("token", token);
    body.set("legal_name", form.legal_name);
    body.set("dba_name", form.dba_name);
    body.set("contact_name", form.contact_name);
    body.set("email", form.email);
    body.set("phone", form.phone);
    body.set("remit_email", form.remit_email);
    body.set("payment_terms", paymentTerms);
    body.set("remittance_method", form.remittance_method);
    body.set("remit_street", form.remit_street);
    body.set("remit_city", form.remit_city);
    body.set("remit_state", form.remit_state);
    body.set("remit_zip", form.remit_zip);
    body.set("warehouse_zips", form.warehouse_zips);
    body.set("lead_time_days", form.lead_time_days);
    for (const line of form.product_lines) body.append("product_lines", line);
    body.set("w9_via_mercury", form.w9_via_mercury ? "true" : "false");
    if (file) body.set("w9", file);
    const res = await fetch("/api/vendors/apply", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to submit this setup packet.");
      return;
    }
    setSubmittedMethod(form.remittance_method);
    setDone(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/bandit-circle.png" alt="Bandit Wire" width={40} height={40} className="h-10 w-10 rounded-full" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Bandit Wire</p>
              <h1 className="text-xl font-black">Vendor setup packet</h1>
            </div>
          </div>
          <a href="/" className="text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            banditwire.com
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 pb-16">
        {done ? (
          <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
            <h2 className="text-2xl font-black">Packet received</h2>
            <p className="mt-3 text-sm text-[var(--text-secondary)]">
              {isAchRemittanceMethod(submittedMethod)
                ? "Thank you. A separate follow-up email from our banking partner will arrive shortly with a secure link to enter your routing and account numbers. You do not need to enter bank account numbers on this page, and you should watch for that second email."
                : "Thank you. We will mail checks to the remittance address you provided. You will not receive an ACH bank-details email."}
            </p>
            <p className="mt-3 text-sm text-[var(--text-secondary)]">
              Questions? {BRAND.email} · {BRAND.phoneDisplay}
            </p>
          </section>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)} className="space-y-4">
            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                A short packet for industrial baling wire suppliers. No login required. Takes a few minutes.
              </p>
              <p className="rounded-lg border border-[var(--green-border)] bg-[var(--green-bg)] px-3 py-2 text-sm">
                {remittanceNotice}
              </p>
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 grid gap-3 sm:grid-cols-2">
              <label className="text-sm sm:col-span-2">
                Company legal name *
                <input className="input-field mt-1 text-sm" value={form.legal_name} onChange={(e) => setForm((prev) => ({ ...prev, legal_name: e.target.value }))} required />
              </label>
              <label className="text-sm sm:col-span-2">
                DBA (optional)
                <input className="input-field mt-1 text-sm" value={form.dba_name} onChange={(e) => setForm((prev) => ({ ...prev, dba_name: e.target.value }))} />
              </label>
              <label className="text-sm">
                Primary sales / orders contact *
                <input className="input-field mt-1 text-sm" value={form.contact_name} onChange={(e) => setForm((prev) => ({ ...prev, contact_name: e.target.value }))} required />
              </label>
              <label className="text-sm">
                Contact email *
                <input type="email" className="input-field mt-1 text-sm" value={form.email} onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))} required />
              </label>
              <label className="text-sm">
                Contact phone *
                <input className="input-field mt-1 text-sm" value={form.phone} onChange={(e) => setForm((prev) => ({ ...prev, phone: e.target.value }))} required />
              </label>
              <label className="text-sm">
                Accounts receivable / remittance email *
                <input type="email" className="input-field mt-1 text-sm" value={form.remit_email} onChange={(e) => setForm((prev) => ({ ...prev, remit_email: e.target.value }))} required />
              </label>
              <label className="text-sm">
                Standard payment terms
                <select
                  className="input-field mt-1 text-sm"
                  value={form.payment_terms}
                  onChange={(e) => setForm((prev) => ({ ...prev, payment_terms: e.target.value }))}
                >
                  {VENDOR_PAYMENT_TERMS.map((term) => (
                    <option key={term} value={term}>
                      {term === VENDOR_DEFAULT_PAYMENT_TERMS ? "Net 45 (Standard — default)" : term}
                    </option>
                  ))}
                </select>
              </label>
              {selectedOtherTerms ? (
                <label className="text-sm sm:col-span-2">
                  Requested payment terms *
                  <input
                    className="input-field mt-1 text-sm"
                    value={form.requested_payment_terms}
                    onChange={(e) => setForm((prev) => ({ ...prev, requested_payment_terms: e.target.value }))}
                    placeholder="e.g., Net 15, Prepay"
                    required
                  />
                  <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                    Non-standard payment terms require approval before onboarding is finalized.
                  </span>
                </label>
              ) : null}
              <label className="text-sm">
                Preferred remittance method
                <select
                  className="input-field mt-1 text-sm"
                  value={form.remittance_method}
                  onChange={(e) => setForm((prev) => ({ ...prev, remittance_method: e.target.value }))}
                >
                  {VENDOR_REMITTANCE_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {VENDOR_REMITTANCE_METHOD_LABELS[method]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-xs text-[var(--text-secondary)] sm:col-span-2">{remittanceNotice}</p>
              {selectedCheck ? (
                <>
                  <label className="text-sm sm:col-span-2">
                    Remittance mailing address *
                    <input
                      className="input-field mt-1 text-sm"
                      value={form.remit_street}
                      onChange={(e) => setForm((prev) => ({ ...prev, remit_street: e.target.value }))}
                      placeholder="Street address"
                      required
                    />
                  </label>
                  <label className="text-sm">
                    City *
                    <input
                      className="input-field mt-1 text-sm"
                      value={form.remit_city}
                      onChange={(e) => setForm((prev) => ({ ...prev, remit_city: e.target.value }))}
                      required
                    />
                  </label>
                  <label className="text-sm">
                    State *
                    <input
                      className="input-field mt-1 text-sm"
                      value={form.remit_state}
                      onChange={(e) => setForm((prev) => ({ ...prev, remit_state: e.target.value }))}
                      placeholder="IL"
                      maxLength={2}
                      required
                    />
                  </label>
                  <label className="text-sm">
                    ZIP *
                    <input
                      className="input-field mt-1 text-sm"
                      value={form.remit_zip}
                      onChange={(e) => setForm((prev) => ({ ...prev, remit_zip: e.target.value }))}
                      placeholder="60601"
                      required
                    />
                  </label>
                </>
              ) : null}
              <label className="text-sm sm:col-span-2">
                Ship-from warehouse ZIP codes *
                <input className="input-field mt-1 text-sm" value={form.warehouse_zips} onChange={(e) => setForm((prev) => ({ ...prev, warehouse_zips: e.target.value }))} placeholder="60601, 30303, 75201" required />
              </label>
              <label className="text-sm">
                Typical order-to-ship lead time (business days) *
                <input type="number" min={0} max={90} className="input-field mt-1 text-sm" value={form.lead_time_days} onChange={(e) => setForm((prev) => ({ ...prev, lead_time_days: e.target.value }))} placeholder="3" required />
              </label>
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <p className="text-sm font-semibold">Wire product lines supplied *</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {VENDOR_PRODUCT_LINES.map((line) => (
                  <label key={line} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.product_lines.includes(line)} onChange={() => toggleLine(line)} />
                    {line}
                  </label>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <p className="text-sm font-semibold">W-9 PDF</p>
              <label
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragOver(false);
                  takeFile(event.dataTransfer.files[0] ?? null);
                }}
                className={`block cursor-pointer rounded-xl border border-dashed px-4 py-8 text-center text-sm ${
                  dragOver ? "border-[var(--green-accent)] bg-[var(--green-bg)]" : "border-white/20"
                }`}
              >
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(event) => takeFile(event.target.files?.[0] ?? null)}
                />
                {file ? file.name : "Drag and drop a W-9 PDF, or click to choose a file (up to 10MB)."}
              </label>
              <label className="flex items-start gap-2 text-sm text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  className="mt-1"
                  checked={form.w9_via_mercury}
                  onChange={(e) => {
                    setForm((prev) => ({ ...prev, w9_via_mercury: e.target.checked }));
                    if (e.target.checked) setFile(null);
                  }}
                />
                {selectedCheck
                  ? "I will send my W-9 later by email"
                  : "I will upload my W-9 later through our banking partner"}
              </label>
            </section>

            {error ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p> : null}

            {!canSubmit ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Complete the required fields and attach a W-9 or confirm you will upload it later to submit.
              </p>
            ) : null}
            <button type="submit" disabled={busy || !canSubmit} className="btn-primary w-full justify-center disabled:opacity-50">
              {busy ? "Submitting…" : "Submit vendor setup packet"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
