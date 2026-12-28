"use client";

import {
  DESTINATION_ACCESSORIAL_FIELDS,
  type DestinationAccessorials,
} from "@/lib/freight/accessorials";

export default function DeliveryAccessorials({
  idPrefix,
  value,
  onChange,
}: {
  idPrefix: string;
  value: DestinationAccessorials;
  onChange: (next: DestinationAccessorials) => void;
}) {
  return (
    <fieldset className="space-y-2">
      <legend className="input-label">Additional delivery needs (optional)</legend>
      <p className="text-xs text-gray-400">
        Check any that apply so freight can include residential, limited-access, appointment, or inside delivery.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {DESTINATION_ACCESSORIAL_FIELDS.map((field) => {
          const id = `${idPrefix}-${field.key}`;
          return (
            <label
              key={field.key}
              htmlFor={id}
              className={`flex min-h-[44px] cursor-pointer items-start gap-3 rounded-xl border p-3 ${
                value[field.key] ? "border-[#39FF14]" : "border-[#1F2937]"
              }`}
            >
              <input
                id={id}
                name={field.key}
                type="checkbox"
                className="mt-1 h-5 w-5 shrink-0 accent-[var(--green-accent)]"
                checked={value[field.key]}
                onChange={(event) => onChange({ ...value, [field.key]: event.target.checked })}
              />
              <span>
                <span className="block text-sm font-semibold text-white">{field.label}</span>
                <span className="mt-1 block text-xs text-gray-400">{field.hint}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
