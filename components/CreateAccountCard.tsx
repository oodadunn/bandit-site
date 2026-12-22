"use client";

import { useState } from "react";

export default function CreateAccountCard({
  email,
  name,
  company,
}: {
  email: string;
  name?: string;
  company?: string;
}) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [message, setMessage] = useState("");

  async function sendLink() {
    setStatus("sending");
    setMessage("");
    try {
      const res = await fetch("/api/account/magic-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, name, company }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Unable to send the sign-in link.");
      setStatus("sent");
      setMessage(`Check ${email} for your magic sign-in link.`);
    } catch (error) {
      setStatus("error");
      setMessage(error instanceof Error ? error.message : "Unable to send the sign-in link.");
    }
  }

  return (
    <section className="card-dark mb-8">
      <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Create your Bandit Wire account</h2>
      <p className="text-sm text-[var(--text-secondary)] mb-4 leading-relaxed">
        Track this quote and past orders, securely save Card/ACH payment info, and set up recurring auto-deliveries.
      </p>
      <div className="grid sm:grid-cols-2 gap-3 mb-4">
        <label className="text-sm">
          <span className="input-label">Email</span>
          <input className="input-field" value={email} readOnly />
        </label>
        <label className="text-sm">
          <span className="input-label">Company</span>
          <input className="input-field" value={company || name || ""} readOnly />
        </label>
      </div>
      <button
        type="button"
        onClick={() => void sendLink()}
        disabled={status === "sending" || status === "sent"}
        className="btn-primary disabled:opacity-60"
      >
        {status === "sending" ? "Sending link..." : status === "sent" ? "Sign-in link sent" : "Send magic sign-in link"}
      </button>
      {message ? (
        <p className={`mt-3 text-sm ${status === "error" ? "text-red-400" : "text-[var(--text-secondary)]"}`}>{message}</p>
      ) : null}
    </section>
  );
}
