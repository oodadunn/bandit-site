"use client";

import { useState } from "react";

export default function ManageBillingButton({ sessionId }: { sessionId: string }) {
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");
  const [error, setError] = useState("");

  async function openPortal() {
    setStatus("loading");
    setError("");
    try {
      const res = await fetch("/api/stripe/portal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sessionId }),
      });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || "Unable to open billing portal.");
      window.location.href = data.url;
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Unable to open billing portal.");
    }
  }

  return (
    <div>
      <button type="button" onClick={openPortal} disabled={status === "loading"} className="btn-primary disabled:opacity-60">
        {status === "loading" ? "Opening portal..." : "Manage Billing & Subscriptions"}
      </button>
      {error && <p className="text-xs text-red-400 mt-2">{error}</p>}
    </div>
  );
}
