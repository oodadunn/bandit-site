"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FieldError, FormErrorSummary } from "@/components/FormValidation";
import { fieldControlClass, isValidEmail, scrollToFieldIssue, type FieldIssue } from "@/lib/form-field-errors";

type Mode = "magic" | "password";
type Step = "collect" | "code";

export default function AdminLoginClient() {
  const params = useSearchParams();
  const nextPath = useMemo(() => {
    const next = params.get("next");
    return next && next.startsWith("/admin") && !next.startsWith("//") ? next : "/admin/dashboard";
  }, [params]);

  const [mode, setMode] = useState<Mode>("magic");
  const [step, setStep] = useState<Step>("collect");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [purpose, setPurpose] = useState<"magic_link" | "password_2fa">("magic_link");
  const [message, setMessage] = useState("");
  const [error, setError] = useState(params.get("error") === "link" ? "That sign-in link is invalid or expired. Request a new one." : "");
  const [isLoading, setIsLoading] = useState(false);
  const [issues, setIssues] = useState<FieldIssue[]>([]);

  useEffect(() => {
    fetch("/api/admin/auth", { credentials: "include" })
      .then((response) => {
        if (response.ok) window.location.href = nextPath;
      })
      .catch(() => undefined);
  }, [nextPath]);

  async function sendMagic(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidEmail(email)) {
      const nextIssues = [{ id: "email", message: "Enter a valid work email", targetId: "admin-login-email" }];
      setIssues(nextIssues);
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setError("");
    setMessage("");
    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/login/magic", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      setPurpose("magic_link");
      setStep("code");
      setMessage(data.message || "If that email is authorized, we sent a sign-in link and a 6-digit code.");
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function sendPassword(e: React.FormEvent) {
    e.preventDefault();
    const nextIssues: FieldIssue[] = [];
    if (!isValidEmail(email)) nextIssues.push({ id: "email", message: "Enter a valid work email", targetId: "admin-login-password-email" });
    if (!password.trim()) nextIssues.push({ id: "password", message: "Enter the admin password", targetId: "admin-login-password" });
    if (nextIssues.length) {
      setIssues(nextIssues);
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setError("");
    setMessage("");
    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/login/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await response.json();
      if (!data.ok) {
        setError(data.error || "Unable to sign in. Check your details and try again.");
        return;
      }
      setPurpose("password_2fa");
      setStep("code");
      setPassword("");
      setMessage(data.message || "Enter the 6-digit code we emailed you.");
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  async function verifyCode(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      const nextIssues = [{ id: "code", message: "Enter the 6-digit email code", targetId: "admin-login-code" }];
      setIssues(nextIssues);
      scrollToFieldIssue(nextIssues[0]);
      return;
    }
    setIssues([]);
    setError("");
    setIsLoading(true);
    try {
      const response = await fetch("/api/admin/login/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, code, purpose }),
      });
      const data = await response.json();
      if (!data.ok) {
        setError(data.error || "That code is invalid or expired.");
        return;
      }
      window.location.href = nextPath;
    } catch {
      setError("An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex items-center justify-center min-h-screen" style={{ backgroundColor: "var(--bg-primary)" }}>
      <style>{`
        nav, footer, .elevenlabs-convai, [data-elevenlabs] { display: none !important; }
      `}</style>

      <div
        className="w-full max-w-md p-8 rounded-lg shadow-2xl border"
        style={{
          backgroundColor: "var(--bg-card)",
          borderColor: "var(--border-default)",
        }}
      >
        <div className="text-center mb-8">
          <img src="/bandit-circle.png" alt="" className="w-14 h-14 rounded-full mx-auto mb-3" />
          <h1 className="text-3xl font-bold" style={{ color: "var(--green-accent)" }}>
            BANDIT
          </h1>
          <p className="text-sm mt-2" style={{ color: "var(--text-secondary)" }}>
            Bandit Wire Admin
          </p>
        </div>

        {step === "collect" && (
          <div className="grid grid-cols-2 gap-2 mb-6">
            <button
              type="button"
              onClick={() => {
                setMode("magic");
                setError("");
              }}
              className="py-2 rounded-md text-sm font-semibold"
              style={{
                backgroundColor: mode === "magic" ? "var(--green-accent)" : "transparent",
                color: mode === "magic" ? "var(--green-dark)" : "var(--text-secondary)",
                border: "1px solid var(--border-default)",
              }}
            >
              Magic link
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("password");
                setError("");
              }}
              className="py-2 rounded-md text-sm font-semibold"
              style={{
                backgroundColor: mode === "password" ? "var(--green-accent)" : "transparent",
                color: mode === "password" ? "var(--green-dark)" : "var(--text-secondary)",
                border: "1px solid var(--border-default)",
              }}
            >
              Email + password
            </button>
          </div>
        )}

        {step === "collect" && mode === "magic" && (
          <form onSubmit={sendMagic} className="space-y-5" noValidate>
            <label className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }} htmlFor="admin-login-email">
              Work email
              <input
                id="admin-login-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setIssues([]);
                }}
                placeholder="Allowlisted admin email"
                className={fieldControlClass("mt-2 w-full px-4 py-3 rounded-md border focus:outline-none", issues.some((issue) => issue.id === "email"))}
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-input)",
                  color: "var(--text-primary)",
                }}
                required
                disabled={isLoading}
              />
              <FieldError message={issues.find((issue) => issue.id === "email")?.message} />
            </label>
            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 font-bold rounded-md"
              style={{ backgroundColor: "var(--green-accent)", color: "var(--green-dark)", opacity: isLoading ? 0.6 : 1 }}
            >
              {isLoading ? "Sending..." : "Email me a sign-in link"}
            </button>
          </form>
        )}

        {step === "collect" && mode === "password" && (
          <form onSubmit={sendPassword} className="space-y-5" noValidate>
            <label className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }} htmlFor="admin-login-password-email">
              Work email
              <input
                id="admin-login-password-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setIssues((prev) => prev.filter((issue) => issue.id !== "email"));
                }}
                className={fieldControlClass("mt-2 w-full px-4 py-3 rounded-md border focus:outline-none", issues.some((issue) => issue.id === "email"))}
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-input)",
                  color: "var(--text-primary)",
                }}
                required
                disabled={isLoading}
              />
              <FieldError message={issues.find((issue) => issue.id === "email")?.message} />
            </label>
            <label className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }} htmlFor="admin-login-password">
              Admin password
              <input
                id="admin-login-password"
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setIssues((prev) => prev.filter((issue) => issue.id !== "password"));
                }}
                className={fieldControlClass("mt-2 w-full px-4 py-3 rounded-md border focus:outline-none", issues.some((issue) => issue.id === "password"))}
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-input)",
                  color: "var(--text-primary)",
                }}
                required
                disabled={isLoading}
              />
              <FieldError message={issues.find((issue) => issue.id === "password")?.message} />
            </label>
            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 font-bold rounded-md"
              style={{ backgroundColor: "var(--green-accent)", color: "var(--green-dark)", opacity: isLoading ? 0.6 : 1 }}
            >
              {isLoading ? "Checking..." : "Continue to email code"}
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={verifyCode} className="space-y-5" noValidate>
            <label className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }} htmlFor="admin-login-code">
              6-digit email code
              <input
                id="admin-login-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={code}
                onChange={(e) => {
                  setCode(e.target.value);
                  setIssues([]);
                }}
                placeholder="123456"
                className={fieldControlClass("mt-2 w-full px-4 py-3 rounded-md border focus:outline-none tracking-[0.3em] text-center text-xl", issues.some((issue) => issue.id === "code"))}
                style={{
                  backgroundColor: "var(--bg-input)",
                  borderColor: "var(--border-input)",
                  color: "var(--text-primary)",
                }}
                required
                disabled={isLoading}
              />
              <FieldError message={issues.find((issue) => issue.id === "code")?.message} />
            </label>
            {issues.length ? <FormErrorSummary issues={issues} /> : null}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-4 font-bold rounded-md"
              style={{ backgroundColor: "var(--green-accent)", color: "var(--green-dark)", opacity: isLoading ? 0.6 : 1 }}
            >
              {isLoading ? "Verifying..." : "Verify and open admin"}
            </button>
            <button
              type="button"
              className="w-full text-sm"
              style={{ color: "var(--text-secondary)" }}
              onClick={() => {
                setStep("collect");
                setCode("");
                setMessage("");
              }}
            >
              Start over
            </button>
          </form>
        )}

        {message && (
          <p className="text-sm mt-4" style={{ color: "var(--text-secondary)" }}>
            {message}
          </p>
        )}
        {error && (
          <div
            className="p-3 rounded-md text-sm font-medium mt-4"
            style={{
              backgroundColor: "rgba(239, 68, 68, 0.1)",
              borderColor: "rgba(239, 68, 68, 0.3)",
              borderWidth: "1px",
              color: "#EF4444",
            }}
          >
            {error}
          </div>
        )}

        <p className="text-xs text-center mt-6" style={{ color: "var(--text-tertiary)" }}>
          Allowlisted email required. Magic link or password plus a one-time email code.
        </p>
      </div>
    </div>
  );
}
