export type FieldIssue = {
  id: string;
  message: string;
  targetId: string;
};

export function fieldIssueSummary(issues: FieldIssue[]): string {
  if (!issues.length) return "";
  if (issues.length === 1) return issues[0].message;
  return `Fix these fields: ${issues.map((issue) => issue.message).join("; ")}`;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function fieldControlClass(base: string, hasError: boolean): string {
  return hasError ? `${base} input-field-error` : base;
}

export function scrollToFieldIssue(issue: FieldIssue | undefined): void {
  if (!issue || typeof document === "undefined") return;
  const el = document.getElementById(issue.targetId);
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const focusable = el.matches("input, select, textarea, button, [tabindex]")
    ? (el as HTMLElement)
    : el.querySelector<HTMLElement>("input, select, textarea, button, [tabindex]");
  window.setTimeout(() => {
    (focusable ?? (el as HTMLElement)).focus({ preventScroll: true });
  }, 50);
}

export function clearIssue(issues: FieldIssue[], id: string): FieldIssue[] {
  return issues.filter((issue) => issue.id !== id);
}
