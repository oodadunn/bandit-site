"use client";

import Link from "next/link";
import { SMS_OPT_IN_LABEL } from "@/lib/sms-compliance";

export default function SmsOptInCheckbox({
  id,
  checked,
  onChange,
  className = "",
}: {
  id: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  className?: string;
}) {
  return (
    <div className={`rounded-lg border border-[var(--border-default)] px-3 py-3 ${className}`.trim()}>
      <label htmlFor={id} className="flex min-h-[44px] items-start gap-3 cursor-pointer">
        <input
          id={id}
          name="sms_opt_in"
          type="checkbox"
          className="mt-1 h-5 w-5 shrink-0 accent-[var(--green-accent)]"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="text-xs leading-relaxed text-[var(--text-secondary)]">
          {SMS_OPT_IN_LABEL}{" "}
          See our{" "}
          <Link href="/privacy" className="text-[var(--green-accent)] underline" target="_blank" rel="noopener noreferrer">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" className="text-[var(--green-accent)] underline" target="_blank" rel="noopener noreferrer">
            Terms of Service
          </Link>
          . Optional — not required to submit this form.
        </span>
      </label>
    </div>
  );
}
