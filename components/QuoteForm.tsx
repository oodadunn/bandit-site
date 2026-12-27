"use client";
import { useState } from "react";
import { submitLead, type LeadFormType } from "@/lib/supabase";
import { CheckCircle, Loader2, AlertCircle } from "lucide-react";
import UsAddressFields from "./UsAddressFields";
import TaxExemptionFields, { EMPTY_TAX_EXEMPTION, type TaxExemptionFormValue } from "./TaxExemptionFields";
import { appendTaxExemptionToNotes, parseTaxExemption } from "@/lib/tax-exemption";
import { formatDeliveryAddress } from "@/lib/quote-confirmation";
import SmsOptInCheckbox from "./SmsOptInCheckbox";
import { appendSmsOptInToNotes } from "@/lib/sms-compliance";
import { FieldError, FormErrorSummary } from "./FormValidation";
import { fieldControlClass, isValidEmail, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

const EQUIPMENT_TYPES = [
  "Vertical Baler",
  "Horizontal Baler",
  "Auto-Tie Baler",
  "Closed-Door Baler",
  "Two-Ram Baler",
  "Other / Not Sure",
];

interface QuoteFormProps {
  formType?: LeadFormType;
  title?: string;
  subtitle?: string;
  ctaLabel?: string;
  showEquipment?: boolean;
  showUrgency?: boolean;
  compact?: boolean;
}

export default function QuoteForm({
  formType = "service_quote",
  title = "Get a Free Quote",
  subtitle = "We'll get back to you as quickly as we can.",
  ctaLabel = "Request My Quote",
  showEquipment = true,
  showUrgency = false,
  compact = false,
}: QuoteFormProps) {
  const [form, setForm] = useState<{
    name: string; company: string; email: string; phone: string;
    address: string; state: string; city: string; zip: string;
    equipment_type: string; issue_description: string;
    urgency: "emergency" | "urgent" | "standard";
  }>({
    name: "", company: "", email: "", phone: "",
    address: "", state: "", city: "", zip: "",
    equipment_type: "", issue_description: "", urgency: "standard",
  });
  const [taxExemption, setTaxExemption] = useState<TaxExemptionFormValue>(EMPTY_TAX_EXEMPTION);
  const [smsOptIn, setSmsOptIn] = useState(false);
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setIssues((prev) => prev.filter((issue) => issue.id !== e.target.name && issue.id !== "zip" && issue.id !== "address"));
  };

  function quoteFormIssues(): FieldIssue[] {
    const next: FieldIssue[] = [];
    if (!form.name.trim()) next.push({ id: "name", message: "Enter your name", targetId: "lead-name" });
    if (!form.company.trim()) next.push({ id: "company", message: "Enter a company name", targetId: "lead-company" });
    if (!form.phone.trim()) next.push({ id: "phone", message: "Enter a phone number", targetId: "lead-phone" });
    if (form.email.trim() && !isValidEmail(form.email)) {
      next.push({ id: "email", message: "Enter a valid email", targetId: "lead-email" });
    }
    if (!form.address.trim()) next.push({ id: "address", message: "Enter a street address", targetId: "lead-street" });
    if (!form.city.trim()) next.push({ id: "city", message: "Enter a city", targetId: "lead-city" });
    if (!form.state.trim()) next.push({ id: "state", message: "Enter a state", targetId: "lead-state" });
    if (!form.zip.trim()) next.push({ id: "zip", message: "Enter a ZIP code", targetId: "lead-zip" });
    if (formType === "emergency" && !form.issue_description.trim()) {
      next.push({ id: "issue_description", message: "Describe the issue", targetId: "lead-issue" });
    }
    return next;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextIssues = quoteFormIssues();
    if (nextIssues.length) {
      setIssues(nextIssues);
      setStatus("idle");
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setStatus("loading");
    try {
      const tax = parseTaxExemption({
        taxExempt: taxExemption.taxExempt,
        taxExemptionId: taxExemption.taxExemptionId,
        taxExemptionState: taxExemption.taxExemptionState,
        company: form.company,
      });
      const { zip, ...leadFields } = form;
      const leadPayload = {
        ...leadFields,
        address: formatDeliveryAddress({
          deliveryAddress: form.address,
          deliveryCity: form.city,
          deliveryState: form.state,
          deliveryZip: zip,
        }),
        form_type: formType,
        issue_description: appendSmsOptInToNotes(
          appendTaxExemptionToNotes(form.issue_description, tax) || form.issue_description,
          smsOptIn
        ),
        sms_opt_in: smsOptIn,
      };
      const { sms_opt_in: _smsOptIn, ...leadInsert } = leadPayload;
      await submitLead(leadInsert);
      setStatus("success");
      // Also ping n8n webhook for lead routing
      fetch("/api/lead-webhook", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...leadPayload,
          tax_exempt: tax.taxExempt,
          tax_exemption_id: tax.taxExempt ? tax.taxExemptionId : "",
          tax_exemption_state: tax.taxExempt ? tax.taxExemptionState : "",
        }),
      }).catch(() => {}); // non-blocking
    } catch {
      setStatus("error");
      setErrorMsg("Something went wrong. Please call us directly at 857-422-6348.");
    }
  };

  if (status === "success") {
    return (
      <div className="card-dark text-center py-12">
        <CheckCircle className="mx-auto text-[#39FF14] mb-4" size={48} />
        <h3 className="text-xl font-bold text-white mb-2">Quote Request Received!</h3>
        <p className="text-gray-400 text-sm">
          We&apos;ll contact you as quickly as we can. For emergencies, call{" "}
          <a href="tel:+18574226348" className="text-[#39FF14] hover:underline font-mono">
            857-422-6348
          </a>
        </p>
      </div>
    );
  }

  return (
    <div className={compact ? "" : "card-dark"}>
      {!compact && (
        <div className="mb-6">
          <h3 className="text-xl font-bold text-white mb-1">{title}</h3>
          <p className="text-sm text-gray-400">{subtitle}</p>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className={compact ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : "space-y-4"}>
          <div>
            <label className="input-label" htmlFor="lead-name">Name *</label>
            <input id="lead-name" name="name" required value={form.name} onChange={handleChange}
              placeholder="John Smith" className={fieldControlClass("input-field", issues.some((issue) => issue.id === "name"))} />
            <FieldError message={issues.find((issue) => issue.id === "name")?.message} />
          </div>
          <div>
            <label className="input-label" htmlFor="lead-company">Company *</label>
            <input id="lead-company" name="company" required value={form.company} onChange={handleChange}
              placeholder="ABC Distribution" className={fieldControlClass("input-field", issues.some((issue) => issue.id === "company"))} />
            <FieldError message={issues.find((issue) => issue.id === "company")?.message} />
          </div>
          <div>
            <label className="input-label" htmlFor="lead-phone">Phone *</label>
            <input id="lead-phone" name="phone" required type="tel" value={form.phone} onChange={handleChange}
              placeholder="(555) 000-0000" className={fieldControlClass("input-field", issues.some((issue) => issue.id === "phone"))} />
            <FieldError message={issues.find((issue) => issue.id === "phone")?.message} />
          </div>
          <div>
            <label className="input-label" htmlFor="lead-email">Email</label>
            <input id="lead-email" name="email" type="email" value={form.email} onChange={handleChange}
              placeholder="john@company.com" className={fieldControlClass("input-field", issues.some((issue) => issue.id === "email"))} />
            <FieldError message={issues.find((issue) => issue.id === "email")?.message} />
          </div>
          <div className={compact ? "sm:col-span-2" : ""}>
            <UsAddressFields
              idPrefix="lead"
              streetLabel="Street Address"
              streetRequired
              cityRequired
              stateRequired
              zipRequired
              errors={{
                street: issues.find((issue) => issue.id === "address")?.message,
                city: issues.find((issue) => issue.id === "city")?.message,
                state: issues.find((issue) => issue.id === "state")?.message,
                zip: issues.find((issue) => issue.id === "zip")?.message,
              }}
              value={{
                street: form.address,
                city: form.city,
                state: form.state,
                zip: form.zip,
              }}
              onChange={(next) => {
                setForm((prev) => ({
                  ...prev,
                  address: next.street,
                  city: next.city,
                  state: next.state,
                  zip: next.zip,
                }));
                setIssues((prev) => prev.filter((issue) => !["address", "city", "state", "zip"].includes(issue.id)));
              }}
            />
          </div>
          {showEquipment && (
            <div>
              <label className="input-label">Equipment Type</label>
              <select name="equipment_type" value={form.equipment_type} onChange={handleChange} className="input-field">
                <option value="">Select type...</option>
                {EQUIPMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>
          )}
        </div>

        <div>
          <label className="input-label">
            {formType === "emergency" ? "Describe the issue *" : "What do you need help with?"}
          </label>
          <textarea id="lead-issue" name="issue_description" value={form.issue_description} onChange={handleChange}
            rows={3} placeholder="Describe your equipment issue or what you need..."
            className={fieldControlClass("input-field resize-none", issues.some((issue) => issue.id === "issue_description"))} />
          <FieldError message={issues.find((issue) => issue.id === "issue_description")?.message} />
        </div>

        <TaxExemptionFields idPrefix="lead-tax" value={taxExemption} onChange={setTaxExemption} />

        <SmsOptInCheckbox id={`${formType}-sms-opt-in`} checked={smsOptIn} onChange={setSmsOptIn} />

        {showUrgency && (
          <div>
            <label className="input-label">Urgency</label>
            <select name="urgency" value={form.urgency} onChange={handleChange} className="input-field">
              <option value="standard">Standard</option>
              <option value="urgent">Urgent</option>
              <option value="emergency">Emergency — baler down</option>
            </select>
          </div>
        )}

        {issues.length ? <FormErrorSummary issues={issues} /> : null}

        {status === "error" && (
          <div className="flex items-start gap-2 p-3 bg-red-900/20 border border-red-800/40 rounded-lg">
            <AlertCircle size={16} className="text-red-400 mt-0.5 shrink-0" />
            <p className="text-xs text-red-300">{errorMsg}</p>
          </div>
        )}

        <button type="submit" disabled={status === "loading"}
          className="btn-primary w-full justify-center disabled:opacity-60 disabled:cursor-not-allowed">
          {status === "loading" ? (
            <><Loader2 size={16} className="animate-spin" /> Sending...</>
          ) : ctaLabel}
        </button>

        <p className="text-xs text-center text-gray-600">
          No spam. We only contact you about your request.
        </p>
      </form>
    </div>
  );
}
