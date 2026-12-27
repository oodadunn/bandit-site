"use client";

import AddressAutofill from "@/components/AddressAutofill";
import { applyAddressAutofillSelection } from "@/lib/quote-submit";

export type UsAddressValue = {
  street: string;
  city: string;
  state: string;
  zip: string;
};

type Props = {
  idPrefix: string;
  value: UsAddressValue;
  onChange: (next: UsAddressValue) => void;
  streetLabel?: string;
  cityLabel?: string;
  stateLabel?: string;
  zipLabel?: string;
  streetRequired?: boolean;
  cityRequired?: boolean;
  stateRequired?: boolean;
  zipRequired?: boolean;
  streetPlaceholder?: string;
  streetName?: string;
  errors?: Partial<Record<"street" | "city" | "state" | "zip", string>>;
};

export default function UsAddressFields({
  idPrefix,
  value,
  onChange,
  streetLabel = "Street Address",
  cityLabel = "City",
  stateLabel = "State",
  zipLabel = "ZIP",
  streetRequired = false,
  cityRequired = false,
  stateRequired = false,
  zipRequired = false,
  streetPlaceholder = "123 Industrial Blvd",
  streetName,
  errors,
}: Props) {
  return (
    <div className="space-y-4">
      <div>
        <label className="input-label" htmlFor={`${idPrefix}-street`}>
          {streetRequired ? `${streetLabel} *` : streetLabel}
        </label>
        <AddressAutofill
          id={`${idPrefix}-street`}
          name={streetName}
          value={value.street}
          fillMode="street"
          showIcon={false}
          required={streetRequired}
          placeholder={streetPlaceholder}
          invalid={Boolean(errors?.street)}
          onChange={(street) => onChange({ ...value, street })}
          onSelect={(parts) => onChange(applyAddressAutofillSelection(value, parts))}
        />
        {errors?.street ? <p className="field-error">{errors.street}</p> : null}
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <div>
          <label className="input-label" htmlFor={`${idPrefix}-city`}>
            {cityRequired ? `${cityLabel} *` : cityLabel}
          </label>
          <input
            id={`${idPrefix}-city`}
            className={`input-field ${errors?.city ? "input-field-error" : ""}`}
            autoComplete="address-level2"
            required={cityRequired}
            value={value.city}
            aria-invalid={Boolean(errors?.city)}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
          />
          {errors?.city ? <p className="field-error">{errors.city}</p> : null}
        </div>
        <div>
          <label className="input-label" htmlFor={`${idPrefix}-state`}>
            {stateRequired ? `${stateLabel} *` : stateLabel}
          </label>
          <input
            id={`${idPrefix}-state`}
            className={`input-field ${errors?.state ? "input-field-error" : ""}`}
            autoComplete="address-level1"
            required={stateRequired}
            value={value.state}
            aria-invalid={Boolean(errors?.state)}
            onChange={(e) => onChange({ ...value, state: e.target.value })}
          />
          {errors?.state ? <p className="field-error">{errors.state}</p> : null}
        </div>
        <div>
          <label className="input-label" htmlFor={`${idPrefix}-zip`}>
            {zipRequired ? `${zipLabel} *` : zipLabel}
          </label>
          <input
            id={`${idPrefix}-zip`}
            className={`input-field ${errors?.zip ? "input-field-error" : ""}`}
            autoComplete="postal-code"
            required={zipRequired}
            value={value.zip}
            aria-invalid={Boolean(errors?.zip)}
            onChange={(e) => onChange({ ...value, zip: e.target.value })}
          />
          {errors?.zip ? <p className="field-error">{errors.zip}</p> : null}
        </div>
      </div>
    </div>
  );
}
