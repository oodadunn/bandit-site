"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";
import { writeVendorPortalSession } from "@/lib/vendor-portal-session";

export default function VendorCallbackPage() {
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
        if (!cancelled) setMessage("This sign-in link is invalid or expired. Request a new one from Vendor Portal sign-in.");
        return;
      }

      writeVendorPortalSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        email: session.user.email,
      });
      router.replace("/vendor");
    }

    void finish();
    return () => {
      cancelled = true;
    };
  }, [router]);

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)]">
      <main className="mx-auto max-w-2xl px-4 py-16">
        <section className="rounded-2xl border border-[var(--border-default)] bg-[var(--bg-card)] p-5">
          <h1 className="text-2xl font-black">Vendor Portal</h1>
          <p className="mt-3 text-sm text-[var(--text-secondary)]">{message}</p>
        </section>
      </main>
    </div>
  );
}
