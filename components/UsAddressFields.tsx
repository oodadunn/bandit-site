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
          onChange={(street) => onChange({ ...value, street })}
          onSelect={(parts) => onChange(applyAddressAutofillSelection(value, parts))}
        />
      </div>
      <div className="grid sm:grid-cols-3 gap-4">
        <div>
          <label className="input-label" htmlFor={`${idPrefix}-city`}>
            {cityRequired ? `${cityLabel} *` : cityLabel}
          </label>
          <input
            id={`${idPrefix}-city`}
            className="input-field"
            autoComplete="address-level2"
            required={cityRequired}
            value={value.city}
            onChange={(e) => onChange({ ...value, city: e.target.value })}
          />
        </div>
        <div>
          <label className="input-label" htmlFor={`${idPrefix}-state`}>
            {stateRequired ? `${stateLabel} *` : stateLabel}
          </label>
          <input
            id={`${idPrefix}-state`}
            className="input-field"
            autoComplete="address-level1"
            required={stateRequired}
            value={value.state}
            onChange={(e) => onChange({ ...value, state: e.target.value })}
          />
        </div>
        <div>
          <label className="input-label" htmlFor={`${idPrefix}-zip`}>
            {zipRequired ? `${zipLabel} *` : zipLabel}
          </label>
          <input
            id={`${idPrefix}-zip`}
            className="input-field"
            autoComplete="postal-code"
            required={zipRequired}
            value={value.zip}
            onChange={(e) => onChange({ ...value, zip: e.target.value })}
          />
        </div>
      </div>
    </div>
  );
}
