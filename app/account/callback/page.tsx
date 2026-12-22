"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { writeAccountSession } from "@/lib/account-session";

export default function AccountCallbackPage() {
  const router = useRouter();
  const [message, setMessage] = useState("Signing you in…");

  useEffect(() => {
    let cancelled = false;

    async function finish() {
      const url = new URL(window.location.href);
      const code = url.searchParams.get("code");
      if (code) {
        const exchanged = await supabase.auth.exchangeCodeForSession(code);
        if (exchanged.error) {
          if (!cancelled) setMessage(exchanged.error.message);
          return;
        }
      }

      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken) {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken || "",
        });
      }

      const { data } = await supabase.auth.getSession();
      const session = data.session;
      if (!session?.access_token) {
        if (!cancelled) setMessage("This sign-in link is invalid or expired. Request a new one from your quote confirmation.");
        return;
      }

      writeAccountSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        email: session.user.email,
      });
      await fetch("/api/account/link-orders", {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      }).catch(() => undefined);
      router.replace("/account/orders");
    }

    void finish();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="bg-[var(--bg-primary)] py-16">
      <div className="container-site max-w-xl">
        <div className="card-dark">
          <h1 className="text-2xl font-black text-[var(--text-primary)] mb-2">Bandit Wire account</h1>
          <p className="text-sm text-[var(--text-secondary)]">{message}</p>
        </div>
      </div>
    </div>
  );
}
