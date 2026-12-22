import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getSiteBaseUrl } from "@/lib/stripe";
import { sendEmail, wrapEmailHtml, escapeHtml } from "@/lib/email";

export function accountCallbackUrl(): string {
  return `${getSiteBaseUrl()}/account/callback`;
}

export async function sendAccountMagicLink(input: {
  email: string;
  name?: string | null;
  company?: string | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const email = input.email.trim().toLowerCase();
  if (!email.includes("@")) return { ok: false, error: "Enter a valid email address." };
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || !process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return { ok: false, error: "Account sign-in is not configured on this environment yet." };
  }

  try {
    const admin = getSupabaseAdmin();
    const { data, error } = await admin.auth.admin.generateLink({
      type: "magiclink",
      email,
      options: {
        redirectTo: accountCallbackUrl(),
        data: {
          full_name: input.name?.trim() || undefined,
          company: input.company?.trim() || undefined,
        },
      },
    });
    if (error || !data.properties?.action_link) {
      return { ok: false, error: error?.message || "Unable to create a sign-in link." };
    }

    const actionLink = data.properties.action_link;
    const greeting = input.name?.trim() || input.company?.trim() || "there";
    const sent = await sendEmail({
      to: email,
      from: "Bandit Wire Orders <orders@banditwire.com>",
      replyTo: "jason@banditwire.com",
      subject: "Your Bandit Wire sign-in link",
      text: [
        `Hi ${greeting},`,
        "",
        "Use this link to create or open your Bandit Wire account:",
        actionLink,
        "",
        "After you sign in you can track this quote and past orders, save Card/ACH payment info, and set up recurring auto-deliveries.",
        "",
        "Bandit Wire LLC",
      ].join("\n"),
      html: wrapEmailHtml(
        "Your sign-in link",
        `<p>Hi ${escapeHtml(greeting)},</p>
         <p>Use this link to create or open your Bandit Wire account. You can track this quote and past orders, save Card/ACH payment info, and set up recurring auto-deliveries.</p>`,
        { cta: { href: actionLink, label: "Open my Bandit Wire account" } }
      ),
      tags: ["account-magic-link"],
    });
    if (!sent.ok) return { ok: false, error: sent.error || "Unable to send the sign-in email." };
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to send the sign-in link.";
    if (/fetch failed|ENOTFOUND|placeholder/i.test(message)) {
      return { ok: false, error: "Account sign-in is not configured on this environment yet." };
    }
    return { ok: false, error: message };
  }
}

export async function linkWireOrdersToCustomer(userId: string, email: string): Promise<number> {
  const normalized = email.trim().toLowerCase();
  if (!userId || !normalized) return 0;
  const admin = getSupabaseAdmin();
  const { data, error } = await admin
    .from("wire_orders")
    .update({ customer_id: userId })
    .eq("email", normalized)
    .is("customer_id", null)
    .select("id");
  if (error) {
    console.error("link wire orders failed", error);
    return 0;
  }
  return data?.length ?? 0;
}
