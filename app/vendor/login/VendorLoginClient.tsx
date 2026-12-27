"use client";

import { useState } from "react";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, isValidEmail, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

export default function VendorLoginClient({ initialEmail }: { initialEmail: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!isValidEmail(email)) {
      const nextIssues = [{ id: "email", message: "Enter a valid email", targetId: "vendor-login-email" }];
      setIssues(nextIssues);
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setBusy(true);
    setError("");
    const res = await fetch("/api/vendor/magic-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!data.ok) {
      setError(data.error || "Unable to send the sign-in link.");
      return;
    }
    setSent(true);
  }

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-default)] bg-[var(--bg-secondary)]">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            <img src="/bandit-circle.png" alt="Bandit Wire" width={40} height={40} className="h-10 w-10 rounded-full" />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--green-accent)]">Bandit Wire</p>
              <h1 className="text-xl font-black">Vendor Portal</h1>
            </div>
          </div>
          <a href="/" className="text-sm font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]">
            banditwire.com
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 pb-16">
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5 space-y-4">
          <h2 className="text-2xl font-black">Sign in</h2>
          <p className="text-sm text-[var(--text-secondary)]">
            Enter your email for a 1-click sign-in link to your Bandit Wire Vendor Portal.
          </p>
          {sent ? (
            <p className="rounded-lg border border-[var(--green-border)] bg-[var(--green-bg)] px-3 py-2 text-sm">
              Check {email} for your 1-click sign-in link.
            </p>
          ) : (
            <form onSubmit={(event) => void onSubmit(event)} className="space-y-3" noValidate>
              <label className="block text-sm" htmlFor="vendor-login-email">
                Email
                <input
                  id="vendor-login-email"
                  type="email"
                  className={fieldControlClass("input-field mt-1 text-sm", issues.length > 0)}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setIssues([]);
                  }}
                  required
                />
                <FieldError message={issues[0]?.message} />
              </label>
              {issues.length ? <FormErrorSummary issues={issues} /> : null}
              {error ? <p className="text-sm text-red-400">{error}</p> : null}
              <button type="submit" disabled={busy} className="btn-primary w-full justify-center disabled:opacity-50">
                {busy ? "Sending link…" : "Email me a sign-in link"}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
