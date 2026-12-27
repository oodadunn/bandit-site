"use client";

import { scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

export function FieldError({ id, message }: { id?: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="field-error" role="alert">
      {message}
    </p>
  );
}

export function FormErrorSummary({
  issues,
  summaryId = "form-error-summary",
}: {
  issues: FieldIssue[];
  summaryId?: string;
}) {
  if (!issues.length) return null;
  return (
    <div id={summaryId} className="form-error-summary" role="alert">
      <p className="font-semibold">
        {issues.length === 1 ? issues[0].message : "Fix the highlighted fields to continue."}
      </p>
      {issues.length > 1 ? (
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {issues.map((issue) => (
            <li key={issue.id}>
              <button
                type="button"
                className="text-left underline decoration-red-400/60 hover:decoration-red-300"
                onClick={() => scrollToFieldIssue(issue)}
              >
                {issue.message}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button
          type="button"
          className="mt-1 text-left underline decoration-red-400/60 hover:decoration-red-300"
          onClick={() => scrollToFieldIssue(issues[0])}
        >
          Go to this field
        </button>
      )}
    </div>
  );
}
