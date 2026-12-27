"use client";

import { useEffect, useMemo, useState } from "react";
import { BRAND } from "@/lib/brand";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { clearIssue, fieldControlClass, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";
import {
  VENDOR_BANKING_FOLLOW_UP_NOTICE,
  VENDOR_DEFAULT_PAYMENT_TERMS,
  VENDOR_OTHER_PAYMENT_TERMS,
  VENDOR_PAYMENT_TERMS,
  VENDOR_PRODUCT_LINES,
  VENDOR_REMITTANCE_METHOD_LABELS,
  VENDOR_REMITTANCE_METHODS,
  isStandardVendorPaymentTerms,
  normalizeRemittanceMethod,
  vendorApplyFieldIssues,
} from "@/lib/vendor-onboarding-shared";
import SmsOptInCheckbox from "@/components/SmsOptInCheckbox";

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
  warehouse_zips: "",
  lead_time_days: "",
  product_lines: [] as string[],
};

function paymentTermsChoice(value: string): string {
  return isStandardVendorPaymentTerms(value) ? value : VENDOR_OTHER_PAYMENT_TERMS;
}

function issueFor(issues: FieldIssue[], id: string): string | undefined {
  return issues.find((issue) => issue.id === id)?.message;
}

export default function VendorApplyClient({ token }: { token: string | null }) {
  const [form, setForm] = useState(emptyForm);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [issues, setIssues] = useState<FieldIssue[]>([]);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!token) return;
    void fetch(`/api/vendors/apply?token=${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok || !data.invite) {
          setInviteError(data.error || "This setup link is invalid or expired. You can still submit a new packet.");
          return;
        }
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
      .catch(() => {
        setInviteError("Unable to load this setup link. You can still submit a new packet.");
      });
  }, [token]);

  const selectedOtherTerms = form.payment_terms === VENDOR_OTHER_PAYMENT_TERMS;

  const currentIssues = useMemo(
    () =>
      vendorApplyFieldIssues({
        ...form,
        payment_terms: selectedOtherTerms ? VENDOR_OTHER_PAYMENT_TERMS : form.payment_terms,
        requested_payment_terms: form.requested_payment_terms,
      }),
    [form, selectedOtherTerms]
  );

  function updateField<K extends keyof typeof emptyForm>(key: K, value: (typeof emptyForm)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setIssues((prev) => clearIssue(prev, String(key)));
    setError("");
  }

  function toggleLine(line: string) {
    setForm((prev) => ({
      ...prev,
      product_lines: prev.product_lines.includes(line)
        ? prev.product_lines.filter((item) => item !== line)
        : [...prev.product_lines, line],
    }));
    setIssues((prev) => clearIssue(prev, "product_lines"));
    setError("");
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const nextIssues = currentIssues;
    if (nextIssues.length) {
      setIssues(nextIssues);
      setError("");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setBusy(true);
    setError("");
    setIssues([]);
    const paymentTerms = selectedOtherTerms ? form.requested_payment_terms.trim() : form.payment_terms;
    const body = new FormData();
    if (token) body.set("token", token);
    body.set("legal_name", form.legal_name);
    body.set("dba_name", form.dba_name);
    body.set("contact_name", form.contact_name);
    body.set("email", form.email);
    body.set("phone", form.phone);
    body.set("sms_opt_in", smsOptIn ? "true" : "false");
    body.set("remit_email", form.remit_email);
    body.set("payment_terms", paymentTerms);
    body.set("remittance_method", form.remittance_method);
    body.set("warehouse_zips", form.warehouse_zips);
    body.set("lead_time_days", form.lead_time_days);
    for (const line of form.product_lines) body.append("product_lines", line);
    const res = await fetch("/api/vendors/apply", { method: "POST", body });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      const serverIssues = vendorApplyFieldIssues({
        ...form,
        payment_terms: selectedOtherTerms ? VENDOR_OTHER_PAYMENT_TERMS : form.payment_terms,
      });
      if (serverIssues.length) {
        setIssues(serverIssues);
        scrollToFieldIssue(serverIssues[0]);
      }
      setError(data.error || "Unable to submit this setup packet.");
      return;
    }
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
            <p className="mt-3 text-sm text-[var(--text-secondary)]">Thank you. We received your company details.</p>
            <p className="mt-3 text-sm text-[var(--text-secondary)]">{VENDOR_BANKING_FOLLOW_UP_NOTICE}</p>
            <a href="/vendor" className="btn-primary mt-4 inline-flex">
              Open Your Vendor Portal
            </a>
            <p className="mt-3 text-sm text-[var(--text-secondary)]">
              Questions? {BRAND.email} · {BRAND.phoneDisplay}
            </p>
          </section>
        ) : (
          <form onSubmit={(event) => void onSubmit(event)} className="space-y-4" noValidate>
            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                A short packet for industrial baling wire suppliers. No login required. Takes a few minutes.
              </p>
              <p className="rounded-lg border border-[var(--green-border)] bg-[var(--green-bg)] px-3 py-2 text-sm">
                {VENDOR_BANKING_FOLLOW_UP_NOTICE}
              </p>
              {inviteError ? (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
                  {inviteError}
                </p>
              ) : null}
            </section>

            <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 grid gap-3 sm:grid-cols-2">
              <label className="text-sm sm:col-span-2" htmlFor="vendor-apply-legal-name">
                Company legal name *
                <input
                  id="vendor-apply-legal-name"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "legal_name")))}
                  value={form.legal_name}
                  onChange={(e) => updateField("legal_name", e.target.value)}
                  aria-invalid={Boolean(issueFor(issues, "legal_name"))}
                  aria-describedby={issueFor(issues, "legal_name") ? "vendor-apply-legal-name-error" : undefined}
                  required
                />
                <FieldError id="vendor-apply-legal-name-error" message={issueFor(issues, "legal_name")} />
              </label>
              <label className="text-sm sm:col-span-2" htmlFor="vendor-apply-dba-name">
                DBA (optional)
                <input
                  id="vendor-apply-dba-name"
                  className="input-field mt-1 text-sm"
                  value={form.dba_name}
                  onChange={(e) => updateField("dba_name", e.target.value)}
                />
              </label>
              <label className="text-sm" htmlFor="vendor-apply-contact-name">
                Primary sales / orders contact *
                <input
                  id="vendor-apply-contact-name"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "contact_name")))}
                  value={form.contact_name}
                  onChange={(e) => updateField("contact_name", e.target.value)}
                  aria-invalid={Boolean(issueFor(issues, "contact_name"))}
                  required
                />
                <FieldError message={issueFor(issues, "contact_name")} />
              </label>
              <label className="text-sm" htmlFor="vendor-apply-email">
                Contact email *
                <input
                  id="vendor-apply-email"
                  type="email"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "email")))}
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                  aria-invalid={Boolean(issueFor(issues, "email"))}
                  required
                />
                <FieldError message={issueFor(issues, "email")} />
              </label>
              <label className="text-sm" htmlFor="vendor-apply-phone">
                Contact phone *
                <input
                  id="vendor-apply-phone"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "phone")))}
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                  aria-invalid={Boolean(issueFor(issues, "phone"))}
                  required
                />
                <FieldError message={issueFor(issues, "phone")} />
              </label>
              <div className="sm:col-span-2">
                <SmsOptInCheckbox id="vendor-apply-sms-opt-in" checked={smsOptIn} onChange={setSmsOptIn} />
              </div>
              <label className="text-sm" htmlFor="vendor-apply-remit-email">
                Accounts receivable / remittance email *
                <input
                  id="vendor-apply-remit-email"
                  type="email"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "remit_email")))}
                  value={form.remit_email}
                  onChange={(e) => updateField("remit_email", e.target.value)}
                  aria-invalid={Boolean(issueFor(issues, "remit_email"))}
                  required
                />
                <FieldError message={issueFor(issues, "remit_email")} />
              </label>
              <label className="text-sm" htmlFor="vendor-apply-payment-terms">
                Standard payment terms
                <select
                  id="vendor-apply-payment-terms"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "payment_terms")))}
                  value={form.payment_terms}
                  onChange={(e) => updateField("payment_terms", e.target.value)}
                >
                  {VENDOR_PAYMENT_TERMS.map((term) => (
                    <option key={term} value={term}>
                      {term === VENDOR_DEFAULT_PAYMENT_TERMS ? "Net 45 (Standard — default)" : term}
                    </option>
                  ))}
                </select>
                <FieldError message={issueFor(issues, "payment_terms")} />
              </label>
              {selectedOtherTerms ? (
                <label className="text-sm sm:col-span-2" htmlFor="vendor-apply-requested-payment-terms">
                  Requested payment terms *
                  <input
                    id="vendor-apply-requested-payment-terms"
                    className={fieldControlClass(
                      "input-field mt-1 text-sm",
                      Boolean(issueFor(issues, "requested_payment_terms"))
                    )}
                    value={form.requested_payment_terms}
                    onChange={(e) => updateField("requested_payment_terms", e.target.value)}
                    placeholder="e.g., Net 15, Prepay"
                    aria-invalid={Boolean(issueFor(issues, "requested_payment_terms"))}
                    required
                  />
                  <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                    Non-standard payment terms require approval before onboarding is finalized.
                  </span>
                  <FieldError message={issueFor(issues, "requested_payment_terms")} />
                </label>
              ) : null}
              <label className="text-sm" htmlFor="vendor-apply-remittance-method">
                Preferred remittance method
                <select
                  id="vendor-apply-remittance-method"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "remittance_method")))}
                  value={form.remittance_method}
                  onChange={(e) => updateField("remittance_method", e.target.value)}
                >
                  {VENDOR_REMITTANCE_METHODS.map((method) => (
                    <option key={method} value={method}>
                      {VENDOR_REMITTANCE_METHOD_LABELS[method]}
                    </option>
                  ))}
                </select>
                <FieldError message={issueFor(issues, "remittance_method")} />
              </label>
              <label className="text-sm sm:col-span-2" htmlFor="vendor-apply-warehouse-zips">
                Ship-from warehouse ZIP codes *
                <input
                  id="vendor-apply-warehouse-zips"
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "warehouse_zips")))}
                  value={form.warehouse_zips}
                  onChange={(e) => updateField("warehouse_zips", e.target.value)}
                  placeholder="60601, 30303, 75201"
                  aria-invalid={Boolean(issueFor(issues, "warehouse_zips"))}
                  required
                />
                <span className="mt-1 block text-xs text-[var(--text-secondary)]">
                  Separate multiple ZIP codes with commas.
                </span>
                <FieldError message={issueFor(issues, "warehouse_zips")} />
              </label>
              <label className="text-sm" htmlFor="vendor-apply-lead-time">
                Typical order-to-ship lead time (business days) *
                <input
                  id="vendor-apply-lead-time"
                  type="number"
                  min={0}
                  max={90}
                  step={1}
                  className={fieldControlClass("input-field mt-1 text-sm", Boolean(issueFor(issues, "lead_time_days")))}
                  value={form.lead_time_days}
                  onChange={(e) => updateField("lead_time_days", e.target.value)}
                  placeholder="3"
                  aria-invalid={Boolean(issueFor(issues, "lead_time_days"))}
                  required
                />
                <FieldError message={issueFor(issues, "lead_time_days")} />
              </label>
            </section>

            <section
              id="vendor-apply-product-lines"
              tabIndex={-1}
              className={`rounded-2xl border bg-[var(--bg-card)] p-5 space-y-3 ${
                issueFor(issues, "product_lines") ? "border-red-400" : "border-[var(--border-default)]"
              }`}
            >
              <p className="text-sm font-semibold">Products & services supplied *</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {VENDOR_PRODUCT_LINES.map((line) => (
                  <label key={line} className="flex items-center gap-2 text-sm">
                    <input type="checkbox" checked={form.product_lines.includes(line)} onChange={() => toggleLine(line)} />
                    {line}
                  </label>
                ))}
              </div>
              <FieldError message={issueFor(issues, "product_lines")} />
            </section>

            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            {error ? <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p> : null}

            <button type="submit" disabled={busy} className="btn-primary w-full justify-center disabled:opacity-50">
              {busy ? "Submitting…" : "Submit vendor setup packet"}
            </button>
          </form>
        )}
      </main>
    </div>
  );
}
