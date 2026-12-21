"use client";

import { TAX_EXEMPTION_HELPER } from "@/lib/tax-exemption";

export type TaxExemptionFormValue = {
  taxExempt: boolean;
  taxExemptionId: string;
  taxExemptionState: string;
};

export const EMPTY_TAX_EXEMPTION: TaxExemptionFormValue = {
  taxExempt: false,
  taxExemptionId: "",
  taxExemptionState: "",
};

export default function TaxExemptionFields({
  value,
  onChange,
  idPrefix = "tax-exempt",
}: {
  value: TaxExemptionFormValue;
  onChange: (next: TaxExemptionFormValue) => void;
  idPrefix?: string;
}) {
  const checkboxId = `${idPrefix}-checkbox`;
  const idField = `${idPrefix}-id`;
  const stateField = `${idPrefix}-state`;

  return (
    <div className="space-y-3 rounded-lg border border-[#1F2937] px-3 py-3">
      <label htmlFor={checkboxId} className="flex min-h-[44px] items-start gap-3 cursor-pointer">
        <input
          id={checkboxId}
          type="checkbox"
          className="mt-1 h-5 w-5 accent-[var(--green-accent)]"
          checked={value.taxExempt}
          onChange={(event) =>
            onChange({
              ...value,
              taxExempt: event.target.checked,
            })
          }
        />
        <span>
          <span className="block text-sm font-medium text-white">Tax-exempt buyer?</span>
          <span className="block text-xs text-gray-500 mt-0.5">Optional. Your quote or order is never blocked if this is left unchecked.</span>
        </span>
      </label>

      {value.taxExempt && (
        <div className="grid sm:grid-cols-2 gap-3 pl-7">
          <div>
            <label htmlFor={idField} className="input-label">
              Exemption / Resale Certificate ID
            </label>
            <input
              id={idField}
              className="input-field"
              value={value.taxExemptionId}
              onChange={(event) => onChange({ ...value, taxExemptionId: event.target.value })}
              placeholder="Optional"
              autoComplete="off"
            />
          </div>
          <div>
            <label htmlFor={stateField} className="input-label">
              Issuing State
            </label>
            <input
              id={stateField}
              className="input-field"
              value={value.taxExemptionState}
              onChange={(event) => onChange({ ...value, taxExemptionState: event.target.value })}
              placeholder="e.g. TX"
              maxLength={40}
              autoComplete="off"
            />
          </div>
          <p className="sm:col-span-2 text-xs text-gray-400 leading-relaxed">{TAX_EXEMPTION_HELPER}</p>
        </div>
      )}
    </div>
  );
}
